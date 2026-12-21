import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage(),
    errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.error(e);
  });
  await page.emulateMedia({ colorScheme: "dark" });
  page.setDefaultTimeout(10000);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto((process.env.TEST_URL || "http://localhost:5178") + "#me");
    await page.waitForSelector("#google");
    assert(await page.isVisible("#github"));
    const theme = () => page.getAttribute("html", "data-theme");
    const before = await theme();
    if (width === 1440) assert.equal(before, "light");
    assert(await page.isVisible("#theme svg"));
    await page.click("#theme");
    assert.notEqual(await theme(), before);
    const after = await theme();
    await page.reload();
    await page.waitForSelector("#google");
    assert.equal(await theme(), after);
    assert(await page.isHidden("header"));
    assert.equal(await page.locator("#rows").count(), 0);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.goto(
      (process.env.TEST_URL || "http://localhost:5178") + "#invite=CHECK12345",
    );
    await page.click("#switch");
    assert.equal(await page.inputValue("#referral"), "CHECK12345");
    for (const field of ["firstName", "lastName", "nickname"]) {
      assert(await page.isVisible("#" + field));
    }
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.click("#switch");
    await page.click("#forgot");
    assert(await page.isHidden("#password"));
    await page.click("#switch");
  }
  assert.deepEqual(errors, []);
  console.log("Desktop and mobile login checks passed.");
} finally {
  await browser.close();
}
