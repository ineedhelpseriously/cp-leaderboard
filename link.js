import { getAuth, deleteUser } from "firebase/auth";
import { fields, scored, valid } from "./service/platforms";
const endpoint = "https://rankbyte-verification.vercel.app/api/profile";
const settings = {
  Codeforces: [
    "https://codeforces.com/settings/social",
    "Open Settings → Social. Use First name in the English section, not your handle.",
  ],
  LeetCode: [
    "https://leetcode.com/profile/",
    "Open Basic Info → Summary (About Me). Use the public profile summary, not your username.",
  ],
  AtCoder: [
    "https://atcoder.jp/settings",
    "Open your profile settings and find Affiliation.",
  ],
  CodeChef: [
    "https://www.codechef.com/edit",
    "Edit your profile and find the name displayed above your handle.",
  ],
  HackerRank: [
    "https://www.hackerrank.com/profile/",
    "Open your profile and use the edit pencil next to your display name.",
  ],
  GeeksforGeeks: [
    "https://www.geeksforgeeks.org/",
    "Open your profile menu → Edit profile and find your public name.",
  ],
  HackerEarth: [
    "https://www.hackerearth.com/",
    "Open your developer profile → Edit profile and find Full name.",
  ],
  Topcoder: [
    "https://profiles.topcoder.com/",
    "Open your member profile → Edit and find the public description.",
  ],
};
const messages = {
  missing:
    "Code not found. Save the code in the public field and retry with this same code.",
  unavailable:
    "Could not read the public profile. Check the handle and visibility, then retry.",
  expired: "Code expired. Select Get code for a new one.",
  denied: "Sign in again with a verified email.",
  taken: "This profile is already linked to another member.",
  invalid: "Enter a valid handle, without the profile URL.",
  changed: "This link has changed. Reopen Linked profiles.",
  pendingScores:
    "Profile verified. Scores could not be imported. Select Refresh to retry.",
  tooLarge: "Profile verified. Solve history exceeds the import limit.",
  service: "Verification service unavailable. Please retry.",
};
export async function request(payload) {
  const token = await getAuth().currentUser.getIdToken();
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(payload.action === "sync" ? 60000 : 30000),
  });
  return res.json();
}
function create(tag, text, parent) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
export function manage(db, uid, verified, modal) {
  modal(
    '<h2>Linked profiles</h2><p>Each code lasts 30 minutes. Keep your original profile text so you can restore it after verification.</p><div id="providers"></div>',
  );
  const root = document.querySelector("#providers"),
    dialog = root.closest("dialog");
  const timers = new Set();
  dialog.addEventListener("close", () => timers.forEach(clearInterval), {
    once: true,
  });
  for (const [platform, field] of Object.entries(fields)) {
    const row = create("section", "", root),
      head = create("div", "", row);
    let old = verified[platform],
      timer,
      busy = false;
    create("b", platform, head);
    if (!scored.includes(platform)) create("small", "Verification only", head);
    const input = create("input", "", head);
    Object.assign(input, {
      placeholder: "Handle",
      name: platform,
      maxLength: 50,
      value: old?.handle || "",
    });
    input.setAttribute("aria-label", platform);
    const box = create("div", "", row),
      status = create("p", "", row);
    status.setAttribute("role", "status");
    function button(label, fn) {
      const b = create("button", label, box);
      b.type = "button";
      b.onclick = async () => {
        if (busy) return;
        busy = true;
        input.disabled = true;
        for (const btn of box.querySelectorAll("button")) btn.disabled = true;
        try {
          await fn(b);
        } catch {
          status.textContent = "Connection interrupted. Retry when online.";
        } finally {
          busy = false;
          input.disabled = !!old || !!box.querySelector("code");
          for (const btn of box.querySelectorAll("button"))
            btn.disabled = false;
        }
      };
    }
    function clear() {
      clearInterval(timer);
      timers.delete(timer);
      box.replaceChildren();
    }
    async function send(action, code) {
      status.textContent = {
        issue: "Getting your code…",
        verify: "Checking your public profile…",
        sync: "Verified. Importing solves…",
        unlink: "Removing link…",
      }[action];
      const result = await request({
        platform,
        handle: input.value.trim(),
        action,
        code,
      });
      status.textContent = messages[result.state] || "";
      return result;
    }
    async function sync() {
      const r = await send("sync");
      if (r.state === "synced")
        status.textContent = "Verified. Scores updated.";
    }
    function reset() {
      clear();
      input.disabled = !!old;
      if (old) {
        if (scored.includes(platform)) button("Refresh", sync);
        button("Unlink", async () => {
          if (!confirm("Remove this profile and its points?")) return;
          if ((await send("unlink")).state === "removed") {
            old = null;
            input.value = "";
            reset();
          }
        });
      } else
        button("Get code", async () => {
          if (!valid(input.value.trim())) {
            status.textContent = messages.invalid;
            return;
          }
          const r = await send("issue");
          if (r.state === "ready") showCode(r);
          else if (r.state === "linked") {
            old = { handle: input.value.trim() };
            reset();
            status.textContent = "Already verified.";
          }
        });
    }
    function showCode({ code, until, now }) {
      clear();
      const [url, steps] = settings[platform],
        end = Date.now() + until - now;
      const list = create("ol", "", box);
      const first = create("li", "", list);
      const a = create("a", "Open " + platform, first);
      Object.assign(a, {
        href: url,
        rel: "noopener noreferrer",
        target: "_blank",
      });
      first.append(". " + steps);
      create(
        "li",
        "Paste the code as a separate word in " +
          field +
          ", then save your changes.",
        list,
      );
      create(
        "li",
        "Return here and select Verify. Restore your original text once verified.",
        list,
      );
      create("code", code, box);
      const clock = create("small", "", box);
      function tick() {
        const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        clock.textContent =
          "Expires in " +
          Math.floor(remaining / 60) +
          ":" +
          String(remaining % 60).padStart(2, "0");
        if (!remaining && !busy) {
          reset();
          status.textContent = messages.expired;
        }
      }
      timer = setInterval(tick, 1000);
      timers.add(timer);
      tick();
      button("Copy", async () => {
        await navigator.clipboard.writeText(code);
        status.textContent = "Copied.";
      });
      button("Verify", async (b) => {
        b.textContent = "Retry";
        const r = await send("verify", code);
        if (r.state === "expired") {
          reset();
          return;
        }
        if (r.state !== "linked") return;
        old = { handle: input.value.trim() };
        reset();
        status.textContent = "Verified. You can restore your original text.";
        if (scored.includes(platform)) await sync();
      });
      button("Back", () => {
        reset();
        status.textContent = "";
      });
    }
    reset();
  }
}

export async function deleteProfile(uid) {
  const user = getAuth().currentUser;
  if (!user || user.uid !== uid) return "reauth";
  const { state } = await request({ action: "deleteProfile" });
  if (state !== "erased") return state;
  try {
    await deleteUser(user);
    return "deleted";
  } catch {
    return "partial";
  }
}
