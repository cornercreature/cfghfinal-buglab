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
