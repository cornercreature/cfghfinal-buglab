const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { runCheck, openPlateTools } = require("./browser.cjs");

test("canvas births follow the highlighted tank card until refresh", () =>
  runCheck(async (browser, url) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url);
    await openPlateTools(page,"lab","tank");
    const starter = page.locator(".starter-grid .tank-pick").first();
    await starter.waitFor();
    const colors = () => page.evaluate(() => state.bugs.map(b => b.color));
    await page.mouse.click(620, 210);
    assert.deepEqual(await colors(), []);

    const lab = page.locator('[data-name="lab"]');
    await lab.getByLabel("Hex color").fill("#3366CC");
    await lab.getByRole("button", { name: "Add", exact: true }).click();
    await lab.locator('[data-cmd="add"]').click();
    const saved = page.getByRole("button", { name: "Select variety 1" });
    await saved.click();
    assert.equal(await saved.getAttribute("aria-pressed"), "true");
    assert.deepEqual(await colors(), []);
    await page.mouse.click(620, 210);
    await page.mouse.click(800, 400);
    assert.deepEqual(await colors(), ["#3366cc", "#3366cc"]);

    await starter.focus();
    await starter.press("Enter");
    await page.mouse.click(700, 620);
    assert.equal((await colors())[2], await page.evaluate(() => state.tank[0].color));
    assert.equal(await saved.getAttribute("aria-pressed"), "false");

    await saved.click();
    await page.getByRole("button", { name: "Remove variety 1" }).click();
    assert.equal(await starter.getAttribute("aria-pressed"), "true");
    await page.reload();
    await openPlateTools(page,"tank");
    await starter.waitFor();
    assert.equal(await page.locator('.tank-pick[aria-pressed="true"]').count(), 0);
    await page.mouse.click(620, 210);
    assert.deepEqual(await colors(), []);
  }, path.resolve(__dirname, "../game")));
