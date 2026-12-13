const {test} = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {runCheck} = require("./browser.cjs");

test("held food and oil tools sample the current zoom", () => runCheck(async (browser,url)=>{
  const page=await browser.newPage();
  await page.goto(url);
  await page.waitForFunction(()=>state.ready);
  await page.evaluate(()=>{
    closeAllTools();
    createWindow("food");
    state.foodMode=true;
    foodBrush.texture="flat";
    zoomAt(0,0,.5);
  });
  await page.mouse.move(180,210);
  await page.mouse.down();
  await page.mouse.move(225,210);
  await page.mouse.wheel(0,-500);
  await page.waitForFunction(()=>camera.zoom===1);
  await page.mouse.move(310,210);
  await page.mouse.up();
  const widths=await page.evaluate(()=>{
    function paintedWidth(x) {
      let count=0;
      for(let y=380;y<460;y++) if(nearestFlatFood(x+.5,y+.5,.1,"flat"))count++;
      return count;
    }
    return [paintedWidth(390),paintedWidth(490)];
  });
  assert.deepEqual(widths,[48,24]);
  await page.evaluate(()=>{
    Object.assign(camera,{x:0,y:0,zoom:.5});
    foodBrush.texture="alphabet";$("letterStep").value=32;
  });
  await page.mouse.move(180,210);await page.mouse.down();
  await page.mouse.move(228,210);
  await page.evaluate(()=>zoomAt(0,0,2));
  await page.mouse.move(244,210);await page.mouse.up();
  assert.deepEqual(await page.evaluate(()=>state.food.map(f=>[f.x,f.fontSize])),[[360,42],[424,42],[244,21]]);
  await page.evaluate(()=>{
    state.foodMode=false; state.oilMode=true;
    Object.assign(camera,{x:0,y:0,zoom:.5});
    $("oilSize").value=24;
  });
  await page.mouse.move(180,210);await page.mouse.down();
  await page.evaluate(()=>zoomAt(0,0,2));
  await page.mouse.move(200,210);
  await page.evaluate(()=>zoomAt(0,0,.5));
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(()=>oilSegments.map(s=>[s.ax,s.x,s.r])),[[360,360,24],[180,200,12]]);
},path.resolve(__dirname,"../game")));

test("direct file launch loads spider artwork and paints repeating alphabet strokes", () => runCheck(async (browser)=>{
  const page = await browser.newPage();
  await page.goto(require("node:url").pathToFileURL(path.resolve(__dirname, "../game/index.html")).href);
  await page.waitForFunction(() => state.ready);
  assert(await page.evaluate(() => [walkingSprite, idleSprite].every(sprite =>
    Object.values(sprite.images).every(image => image.complete && image.naturalWidth > 0))));
  await page.evaluate(() => closeAllTools());
  await page.click("#foodMode");
  const input = page.getByLabel("Alphabet sequence");
  await input.fill("a  b!");
  await input.press("Enter");
  await page.mouse.move(120, 110);
  await page.mouse.down();
  await page.mouse.move(216, 110);
  await page.mouse.up();
  await page.click('[data-texture="flat"]');
  assert(await input.isHidden());
  await page.click('[data-texture="alphabet"]');
  assert(await input.isVisible());
  await page.mouse.click(260, 110);
  assert.deepEqual(await page.evaluate(() => state.food.map(f => [f.letter,f.x])), [["A",120],["B",216],["A",260]]);
  await input.fill("z09!");
  await page.click("#zoomOut");
  assert.equal(await page.evaluate(() => sequenceIndex), 1);
  for (const x of [280,300,320,340]) await page.mouse.click(x,110);
  assert.deepEqual(await page.evaluate(() => state.food.map(f => f.letter)), ["A","B","A","B","A"]);
  await input.press("Enter");
  await page.mouse.click(360,110);
  assert.equal(await page.evaluate(() => state.food.at(-1).letter), "Z");
  for (const x of [380,400]) await page.mouse.click(x,110);
  assert.deepEqual(await page.evaluate(() => state.food.slice(-2).map(f=>f.letter)), ["0","9"]);
  await input.fill("");
  await input.press("Enter");
  await page.mouse.click(280, 110);
  assert.equal(await page.evaluate(() => state.food.length), 9);
  assert.match(await page.evaluate(() => state.food.at(-1).letter), /^[A-Z0-9]$/);
},path.resolve(__dirname,"../game")));
