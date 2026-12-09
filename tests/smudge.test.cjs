const {test} = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {runCheck} = require("./browser.cjs");

test("another spider's paint transfers locally and fades over 1.5 body lengths", () =>
  runCheck(async (browser,url) => {
    const page = await browser.newPage();
    await page.goto(url);
    await page.waitForFunction(() => state.ready);
    const result = await page.evaluate(() => {
      const blue={id:100,shape:"rectangle",w:24,h:4,scale:1,color:"#0000ff"};
      const yellow={id:101,shape:"rectangle",w:24,h:20,scale:1,color:"#ffff00"};
      function pixel(x,y) {
        const left=Math.floor(x/worldTileSize)*worldTileSize, top=Math.floor(y/worldTileSize)*worldTileSize;
        const tile=trailPages.get(left+","+top);
        return Array.from(tile.ink.getImageData(x-left,y-top,1,1).data).slice(0,3);
      }
      // Only the left half crosses blue. The shared paint straddles a tile boundary.
      stampTrail(blue,380,60,0,1,0);
      stampTrail(yellow,392,60,0,1,0);
      const left=pixel(383,60), right=pixel(384,60), untouched=pixel(400,60);
      camera.zoom=.5;
      for(let y=61;y<=75;y++) stampTrail(yellow,392,y,0,1,1);
      const halfway=pixel(384,75);
      for(let y=76;y<=90;y++) stampTrail(yellow,392,y,0,1,1);
      const end=pixel(384,90);
      for(let y=89;y>=65;y--) stampTrail(yellow,392,y,0,1,1);
      const own=pixel(384,65);
      stampTrail(blue,-40,60,0,1,0);
      paintOil({ax:-40,ay:60,x:-40,y:60,r:18});
      stampTrail(yellow,-40,60,0,1,0);
      return {left,right,untouched,halfway,end,own,erased:pixel(-40,60)};
    });
    const yellow=[255,255,0];
    assert.deepEqual(result.left,result.right);
    assert(result.left[1]>result.left[0] && result.left[1]>result.left[2]);
    assert(result.halfway[0]>result.left[0] && result.halfway[0]<255);
    for(const key of ["untouched","end","own","erased"]) assert.deepEqual(result[key],yellow);
  },path.resolve(__dirname,"../game")));
