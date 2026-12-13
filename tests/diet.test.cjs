const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { runCheck, openPlateTools } = require("./browser.cjs");

test("ranked birth diet, independent reordering and edible targets", () =>
  runCheck(async (browser, url) => {
    const page = await browser.newPage();
    await page.goto(url);
    await openPlateTools(page,"lab","diet");
    const lab = page.locator('[data-name="lab"]');
    await lab.waitFor();
    assert.equal(await page.evaluate(() => state.bugs.length), 0);
    assert(await lab.locator('[data-cmd="spawn"]').isDisabled());
    for (const rule of ["Single letter", "Metal", "Vowels"]) {
      await lab.getByRole("button", {name:"Add",exact:true}).click();
      const field = lab.locator("li").last().getByRole("combobox",{name:/Food preference/});
      await field.click();
      await lab.getByRole("option",{name:rule,exact:true}).click();
      if (rule === "Single letter") {
        const letter = lab.getByLabel("Letter at rank 1",{exact:true}).first();
        await letter.fill("z");
        await letter.press("Enter");
      }
    }
    const second = lab.getByRole("combobox",{name:"Food preference at rank 2"});
    await second.fill("arK");
    assert.deepEqual(await lab.getByRole("option").allTextContents(), ["Marker"]);
    await second.press("Enter");
    await second.click();
    assert.equal(await lab.getByRole("option",{name:"Vowels"}).count(), 0);
    await second.fill("no match");
    await second.press("Escape");
    assert.equal(await second.inputValue(), "Marker");
    await second.fill("met");
    await second.press("Enter");
    assert(await lab.getByRole("button",{name:"Add",exact:true}).isDisabled());
    await lab.locator('[data-cmd="add"]').click();
    await lab.locator('[data-cmd="spawn"]').click();
    const {x,y} = await page.evaluate(() => ({x:state.bugs[0].x,y:state.bugs[0].y}));
    await page.mouse.click(x,y);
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
    assert.deepEqual(await page.evaluate(() => state.tank.find(v => !v.starter).diet), ["Z","metal","vowels"]);
    await page.evaluate(() => {state.food = state.food.filter(f => f.letter === "B");});
    assert.equal(await priority(), "metal");
    await page.evaluate(() => {foodPages.clear();});
    assert.equal(await priority(), null);
    await page.waitForFunction(() => state.selected.idleTime !== null);
  }, path.resolve(__dirname, "../game")));

test("six starter designs persist across reloads alongside six custom slots", () =>
  runCheck(async (browser, url) => {
    const page = await browser.newPage();
    await page.goto(url);
    await openPlateTools(page,"tank");
    const starters = page.locator(".starter-grid .tank-pick");
    await starters.first().waitFor();
    assert.equal(await starters.count(), 6);
    assert.equal(await page.locator(".starter-grid .remove").count(), 0);
    const first = await page.evaluate(() => state.tank.slice());
    assert.equal(new Set(first.map(v => JSON.stringify(v))).size, 6);
    await page.evaluate(() => {
      for (let i = 0; i < 6; i++) state.tank.push({shape:"rectangle", w:90+i, h:150, color:"#112233", diet:["Z"]});
      saveTank();
    });
    await page.reload();
    await openPlateTools(page,"tank");
    await starters.first().waitFor();
    assert.deepEqual(await page.evaluate(() => state.tank.filter(v => v.starter)), first);
    assert.equal(await page.locator(".custom-grid .tank-pick").count(), 6);
    assert.equal(await page.evaluate(() => state.bugs.length), 0);
  }, path.resolve(__dirname, "../game")));
