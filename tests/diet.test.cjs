const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { runCheck } = require("./browser.cjs");

test("ranked birth diet, independent reordering and edible targets", () =>
  runCheck(async (browser, url) => {
    const page = await browser.newPage();
    await page.goto(url);
    const lab = page.locator('[data-name="lab"]');
    await lab.waitFor();
    assert.equal(await page.evaluate(() => state.bugs.length), 0);
    assert(await lab.locator('[data-cmd="spawn"]').isDisabled());
    for (const rule of ["letter", "metal", "vowels"]) {
      await lab.getByLabel("Food preference").selectOption(rule);
      if (rule === "letter") await lab.getByLabel("First letter").selectOption("Z");
      await lab.getByRole("button", {name: "Add choice"}).click();
    }
    await lab.locator('[data-cmd="add"]').click();
    await lab.locator('[data-cmd="spawn"]').click();
    const {x,y} = await page.evaluate(() => ({x:state.bugs[0].x,y:state.bugs[0].y}));
    await page.mouse.click(x,y);
    await page.click('[data-tool="diet"]');
    const priority = () => page.evaluate(() => {
      const target = dietTarget(state.selected);
      return target?.letter ?? target?.type ?? null;
    });
    await page.evaluate(() => {
      const {x,y} = state.selected;
      state.food.push({x:x+250,y,letter:"Z"}, {x:x+150,y,letter:"A"}, {x:x+50,y,letter:"B"});
      paintFoodSection({...foodBrush,texture:"metal",x:x+100,y},x+100,y);
    });
    assert.equal(await priority(), "Z");
    const rows = page.locator('[data-name="diet"] li');
    await rows.nth(2).dragTo(rows.first());
    assert.equal(await priority(), "A");
    assert.deepEqual(await page.evaluate(() => state.tank[0].diet), ["Z","metal","vowels"]);
    await page.evaluate(() => {state.food = state.food.filter(f => f.letter === "B");});
    assert.equal(await priority(), "metal");
    await page.evaluate(() => {foodPages.clear();});
    assert.equal(await priority(), null);
    await page.waitForFunction(() => state.selected.idleTime !== null);
  }, path.resolve(__dirname, "../game")));
