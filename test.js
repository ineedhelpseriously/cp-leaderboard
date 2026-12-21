import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  let page = await browser.newPage(),
    errors = [];
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => {
    errors.push(e);
    console.log(e);
  });
  await page.goto("http://localhost:5178");
  await page.waitForSelector(".mine");
  console.log((await page.innerText("main")).slice(0, 250));
  for (let width of [1440, 390]) {
    await page.setViewportSize({ width, height: 840 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.click('[data-time="7"]');
    await page.fill(".tools input", "Aarav");
    assert.equal(await page.locator("#rows button").count(), 1);
    await page.click("#rows button");
    await page.check("input[type=checkbox]");
    await page.click('[data-go="me"]');
    await page.click("#edit");
    await page.click("#close");
    await page.click('nav [data-go=""]');
    await page.fill(".tools input", "");
    await page.click("#guide");
    await page.click("#close");
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}

