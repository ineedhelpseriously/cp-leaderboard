import { initializeApp, deleteApp } from "firebase/app";
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  updateDoc,
} from "firebase/firestore/lite";
import { perform, eraseProfile } from "./service/verify.js";
import { cfRows } from "./service/providers.js";
import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
const projectId = "demo-rankbyte";
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8181");
process.env.VITE_EMULATE = "1";
process.env.VITE_FIREBASE_CONFIG = JSON.stringify({
  projectId,
  apiKey: "fake",
  authDomain: "localhost",
  appId: "demo",
});
const server = await createServer({
  server: { host: "127.0.0.1", port: 5196, strictPort: true },
});
await server.listen();
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e);
  console.error(e);
});
page.setDefaultTimeout(10000);
const email = "qa" + Date.now() + "@example.com",
  password = "ExamplePassword123";
const auth = "http://127.0.0.1:9099/",
  api = auth + "identitytoolkit.googleapis.com/v1/accounts:";
const db =
  "http://127.0.0.1:8181/v1/projects/demo-rankbyte/databases/(default)/documents/";
async function write(path, fields, token = "owner") {
  return (
    await fetch(db + path, {
      method: "PATCH",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields }),
    })
  ).status;
}
async function post(name, body) {
  let response = await fetch(api + name + "?key=fake", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert(response.ok, await response.clone().text());
  return response.json();
}
async function codes() {
  return (
    await (
      await fetch(auth + "emulator/v1/projects/demo-rankbyte/oobCodes")
    ).json()
  ).oobCodes.filter((x) => x.email === email);
}
const click = (s) => page.click(s),
  wait = (s) => page.waitForSelector(s),
  text = (s) => page.innerText(s);
try {
  await page.goto("http://127.0.0.1:5196");
  await click("#switch");
  await page.fill("#firstName", "Ada");
  await page.fill("#lastName", "Lovelace");
  await page.fill("#nickname", "Tester");
  await page.fill("#referral", "OTHER");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await click("#account .sel");
  await wait("#resend");
  await page.waitForFunction(() =>
    document.querySelector("#notice")?.textContent.includes("sent"),
  );
  await click("#check");
  await page.waitForFunction(() =>
    document.querySelector("#notice").textContent.includes("pending"),
  );
  await click("#resend");
  await page.waitForFunction(() =>
    document.querySelector("#notice").textContent.includes("sent"),
  );
  assert.equal((await codes()).length, 2);
  await click("#exit");
  await wait("#email");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await click("#account .sel");
  await wait("#resend");
  await page.waitForFunction(() =>
    document.querySelector("#notice")?.textContent.includes("sent"),
  );
  let links = await codes();
  assert.equal(links.length, 3);
  const signin = () =>
    post("signInWithPassword", { email, password, returnSecureToken: true });
  let { localId, idToken } = await signin();
  const name = { stringValue: "Tester" },
    identity = {
      name,
      firstName: { stringValue: "Ada" },
      lastName: { stringValue: "Lovelace" },
    },
    member = "members/" + localId;
  assert.equal(await write(member, identity, idToken), 403);
  await write("members/other", { ...identity, name: { stringValue: "Rival" } });
  await post("update", { oobCode: links.at(-1).oobCode });
  await click("#check");
  await wait(".mine");
  await wait("#invite-code");
  assert.match(await text("#inviter-preview"), /Rival/);
  await click("#close");
  console.log("Signup, verification, resend and automatic access passed");
  let token = (await signin()).idToken;
  assert.equal(
    await write(
      member,
      { ...identity, solves: { arrayValue: { values: [] } } },
      token,
    ),
    403,
  );
  assert.equal(await write("members/other", identity, token), 403);
  assert.equal((await fetch(db + member)).status, 403);
  const solve = (title, days, rating) => ({
    mapValue: {
      fields: {
        title: { stringValue: title },
        platform: { stringValue: "Codeforces" },
        rating: { integerValue: String(rating) },
        date: {
          integerValue: String(Math.floor(Date.now() / 86400000) - days),
        },
      },
    },
  });
  const a = solve("A", 1, 900),
    b = solve("B".repeat(80), 14, 1400),
    c = solve("C", 50, 2300);
  assert.equal(
    await write(member, {
      ...identity,
      solves: { arrayValue: { values: [a] } },
    }),
    200,
  );
  assert.equal(
    await write("members/other", {
      name: { stringValue: "Rival" },
      firstName: { stringValue: "Grace" },
      lastName: { stringValue: "Hopper" },
      solves: { arrayValue: { values: [a, b, c] } },
    }),
    200,
  );
  await wait("#rows [data-go=other]");
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    for (let i = 0; i < 2; i++) {
      await click("#theme");
      assert(
        await page.evaluate(() => {
          const rect = (e) => e.getBoundingClientRect();
          const headers = Array.from(document.querySelectorAll("th"));
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            Array.from(document.querySelectorAll("tbody tr")).every((row) =>
              headers.every((h, i) => {
                const a = rect(h),
                  b = rect(row.cells[i]);
                return (
                  Math.abs(a.x + a.width / 2 - b.x - b.width / 2) < 1 &&
                  getComputedStyle(row.cells[i]).textAlign === "center"
                );
              }),
            )
          );
        }),
      );
    }
  }
  await page.setViewportSize({ width: 1280, height: 820 });
  const dims = await page.evaluate(() => {
    const t = document.querySelector("table"),
      r = t.rows[0];
    return [t, r, t.rows[1], ...r.cells].map(
      (el, i) =>
        el.getBoundingClientRect()[i === 1 || i === 2 ? "height" : "width"],
    );
  });
  console.log("Measured table", dims);
  [872, 26, 30.4, 36.8, 754.14, 37.2, 43.86].forEach((v, i) =>
    assert(Math.abs(dims[i] - v) < 0.1),
  );
  console.log("Theme and table alignment passed");
  for (const [n, expected] of [
    [0, 55],
    [30, 10],
    [7, 2],
    [0, 55],
  ]) {
    await click('[data-time="' + n + '"]');
    assert.equal(
      await text("#rows tr:has([data-go=other]) b"),
      String(expected),
    );
  }
  assert(!(await text("#rows")).includes("Grace"));
  await page.fill(".tools input", "Rival");
  assert.equal(await page.locator("#rows button").count(), 1);
  await click("#rows button");
  await wait("#history");
  assert.equal(await page.locator("#delete-profile").count(), 0);
  assert.equal(await text(".person"), "Rival");
  assert.equal(await text(".full-name"), "Grace Hopper");
  assert.equal(await page.locator("#history .solve").count(), 3);
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const rows = await page.locator("#history tbody tr").evaluateAll((rows) =>
      rows.map((row) => ({
        columns: Array.from(
          row.cells,
          (cell) => cell.getBoundingClientRect().left,
        ),
        color: getComputedStyle(row.querySelector("b")).color,
        right: row.getBoundingClientRect().right,
      })),
    );
    assert.equal(new Set(rows.map((r) => r.color)).size, 3);
    for (const row of rows) {
      assert.deepEqual(row.columns, rows[0].columns);
      assert(row.right <= width);
    }
    await click("#theme");
  }
  console.log("Mobile and desktop solve grid and score colours passed");
  await page.check("input[type=checkbox]");
  assert.equal(await page.locator("#history .solve").count(), 2);
  await page.selectOption("select", "LeetCode");
  assert.equal(await page.locator("#history .solve").count(), 0);
  await click("[data-go=me]");
  await click("#edit");
  await page.fill("input[name=Codeforces]", "Example");
  const app = initializeApp({ projectId });
  const worker = getFirestore(app);
  connectFirestoreEmulator(worker, "127.0.0.1", 8181, {
    mockUserToken: { sub: "CCN8Pam76tgpl0J3zsGrWRDoYGx2" },
  });
  try {
    const section = page.locator("#providers section").first();
    let visible = "Wrong",
      calls = 0;
    const fake = async () => {
      calls++;
      return visible;
    };
    const sub = {
      verdict: "OK",
      creationTimeSeconds: Date.now() / 1000,
      problem: { name: "Sample", index: "A", contestId: 100, rating: 1400 },
    };
    const load = async () => [
      ...cfRows([sub, sub, { ...sub, verdict: "WRONG_ANSWER" }]).values(),
    ];
    const target = { platform: "Codeforces", handle: "Example" };
    await page.route(
      "https://rankbyte-verification.vercel.app/api/profile",
      async (route) => {
        const payload = route.request().postDataJSON();
        const json = await perform(worker, localId, payload, fake, load);
        await route.fulfill({
          json,
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      },
    );
    const clickLabel = (label) =>
      section.getByRole("button", { name: label, exact: true }).click();
    await clickLabel("Get code");
    const original = await section.locator("code").innerText();
    assert.match(await section.innerText(), /Settings → Social/);
    await clickLabel("Back");
    await clickLabel("Get code");
    assert.equal(await section.locator("code").innerText(), original);
    await clickLabel("Verify");
    await section.getByText(/Code not found/).waitFor();
    assert.equal(calls, 1);
    assert.equal(await page.locator(".stack a").count(), 0);
    assert.equal(await section.locator("code").innerText(), original);
    await updateDoc(
      doc(worker, "claims", "challenge_" + localId + "_Codeforces_Example"),
      { until: Date.now() - 100 },
    );
    await clickLabel("Retry");
    await section.getByText(/Code expired/).waitFor();
    assert.equal(calls, 1);
    await clickLabel("Get code");
    visible = await section.locator("code").innerText();
    assert.notEqual(visible, original);
    await clickLabel("Verify");
    await section.getByText(/Scores updated/).waitFor();
    assert.equal(calls, 2);
    console.log(
      "Single lookup, stable retry, expiry, fresh code and verified import passed",
    );
    await click("#close");
    await wait(".stack a");
    assert.match(await text("h3"), /10 pts/);
    assert.equal(
      await write(
        member,
        { ...identity, verified: { mapValue: { fields: { fake: name } } } },
        token,
      ),
      403,
    );
    console.log(
      "Ownership, duplicate solves, score refresh and forged link rejection passed",
    );
  } finally {
    await deleteApp(app);
  }
  await wait(".stack a");
  await page.reload();
  await wait(".stack a");
  assert.match(await page.getAttribute(".stack a", "href"), /Example$/);
  await click("#guide");
  await wait("dialog .problem");
  await click("dialog h2");
  assert(await page.isVisible("dialog"));
  await page.mouse.click(4, 200);
  assert(await page.isHidden("dialog"));
  await click("#edit");
  await wait("#providers");
  await page.mouse.click(4, 200);
  assert(await page.isHidden("dialog"));
  await click("#guide");
  await page.keyboard.press("Escape");
  assert(await page.isHidden("dialog"));
  await click("#guide");
  await click("#close");
  console.log(
    "Score integrity, live updates, time ranges, search, compare, profile save and restore passed",
  );
  await page.route("**/google.firestore.v1.Firestore/**", (r) => r.abort());
  await page.reload();
  await page.waitForSelector("#retry", { timeout: 16000 });
  await page.unrouteAll();
  await click("#retry");
  await wait("#edit");
  console.log("Stalled database recovery passed");
  await click("#login");
  await wait("#forgot");
  await click("#forgot");
  await page.fill("#email", email);
  await click("#account .sel");
  await page.waitForFunction(() =>
    document.querySelector("#notice").textContent.includes("inbox"),
  );
  let reset = (await codes()).find((x) => x.requestType === "PASSWORD_RESET");
  assert(reset);
  await post("resetPassword", {
    oobCode: reset.oobCode,
    newPassword: password + "2",
  });
  await click("#switch");
  await page.fill("#email", email);
  await page.fill("#password", password + "2");
  await click("#account .sel");
  await wait("#edit");
  assert.equal(await text(".person"), "Tester");
  assert.equal(await text(".full-name"), "Ada Lovelace");
  // A verified account without a signup draft uses the shared profile setup.
  const readDoc = async (path) =>
    fetch(db + path, { headers: { Authorization: "Bearer owner" } });
  const old = (await (await readDoc(member)).json()).fields;
  assert.equal(await write(member, { name, verified: old.verified }), 200);
  await page.reload();
  await wait("#setup");
  await page.fill("#firstName", "Ada");
  await page.fill("#lastName", "Lovelace");
  await page.fill("#nickname", "  Analyst  ");
  await click("#setup .sel");
  await wait("#edit");
  await page.reload();
  await wait("#edit");
  assert.equal(await text(".person"), "Analyst");
  assert.equal(await text(".full-name"), "Ada Lovelace");
  console.log("First-time profile setup and saved alias passed");
  await click("#delete-profile");
  assert.match(await text("dialog"), /cannot be undone/);
  await click("#keep");
  assert.equal((await readDoc(member)).status, 200);
  const cleanup = initializeApp({ projectId }, "cleanup");
  try {
    const database = getFirestore(cleanup);
    connectFirestoreEmulator(database, "127.0.0.1", 8181, {
      mockUserToken: { sub: "CCN8Pam76tgpl0J3zsGrWRDoYGx2" },
    });
    const refer = (from, inviter) =>
      perform(database, from, { action: "refer", inviter }).then(
        (r) => r.state,
      );
    assert.equal(await refer(localId, localId), "cycle");
    assert.equal(await refer(localId, "missing"), "invalid");
    const freshToken = (
      await post("signInWithPassword", {
        email,
        password: password + "2",
        returnSecureToken: true,
      })
    ).idToken;
    assert.equal(
      await write(
        member,
        { ...identity, referredBy: { stringValue: "other" } },
        freshToken,
      ),
      403,
    );
    const endpoint = "https://rankbyte-verification.vercel.app/api/profile";
    await page.route(endpoint, async (route) => {
      const payload = route.request().postDataJSON();
      const json = await perform(database, localId, payload);
      await route.fulfill({
        json,
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    });
    const myCode = await text(".invite-panel code");
    await page.goto("http://127.0.0.1:5196/#invite=OTHER");
    await wait("#invite-code");
    assert.match(await text("#inviter-preview"), /Rival/);
    await click("#close");
    await click(".add-invite");
    await page.fill("#invite-code", myCode);
    assert(await page.isDisabled("#invite-form button"));
    await page.fill("#invite-code", "http://127.0.0.1:5196/#invite=OTHER");
    await click("#invite-form button");
    await wait(".forest li li .self");
    assert.equal(await page.locator(".add-invite").count(), 0);
    await click(".fold");
    assert(await page.isHidden(".self"));
    await click("#center");
    await wait(".self");
    await click("#in");
    await click("#out");
    await click('.forest [data-go="other"]');
    await wait(".full-name");
    assert.equal(await text(".full-name"), "Grace Hopper");
    await click("#my");
    await wait(".invite-panel");
    assert.match(await text(".invite-panel"), /Invited by Rival/);
    await page.reload();
    await wait(".invite-panel");
    assert.equal(await page.locator(".add-invite").count(), 0);
    assert.equal(await refer(localId, "other"), "saved");
    assert.equal(await refer("other", localId), "cycle");
    for (const id of ["a", "b", "c"]) await write("members/" + id, identity);
    assert.equal(await refer(localId, "a"), "locked");
    const pair = await Promise.all([refer("a", "b"), refer("b", "a")]);
    assert.deepEqual(pair.sort(), ["cycle", "saved"]);
    const attempts = await Promise.all([refer("c", "other"), refer("c", "a")]);
    assert.deepEqual(attempts.sort(), ["locked", "saved"]);
    console.log(
      "Invite link, later referral, immutable inviter, network and concurrent cycle tests passed",
    );
    const ticket = "claims/challenge_" + localId + "_AtCoder_Unfinished";
    await write(ticket, { code: name });
    assert.equal((await readDoc("claims/Codeforces_example")).status, 200);
    await page.route(
      "https://rankbyte-verification.vercel.app/api/profile",
      async (route) => {
        assert.deepEqual(route.request().postDataJSON(), {
          action: "deleteProfile",
        });
        const json = await eraseProfile(database, localId);
        await route.fulfill({
          json,
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      },
    );
    await click("#delete-profile");
    await click("#erase");
    await wait("#forgot");
    for (const path of [member, ticket, "claims/Codeforces_example"])
      assert.equal((await readDoc(path)).status, 404);
    assert.equal((await readDoc("members/other")).status, 200);
    const login = await fetch(api + "signInWithPassword?key=fake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: password + "2",
        returnSecureToken: true,
      }),
    });
    assert.equal(login.status, 400);
    console.log(
      "Cancel, self-deletion, login removal and handle release passed",
    );
  } finally {
    await deleteApp(cleanup);
  }
  assert.deepEqual(errors, []);
  console.log("Sign out, password reset, sign in passed");
} catch (e) {
  console.log((await text("body")).slice(-350));
  throw e;
} finally {
  await browser.close();
  await server.close();
}
