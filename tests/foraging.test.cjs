const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { runCheck } = require("./browser.cjs");

test("spiders wander toward ranked food and bite across a painted patch", () =>
  runCheck(async (browser, url) => {
    const page = await browser.newPage();
    await page.goto(url);
    await page.waitForFunction(() => state.ready);
    const result = await page.evaluate(() => {
      let seed = 7;
      const originalRandom = Math.random;
      Math.random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 2 ** 32;
      };
      try {
        const b = spawn(100, 200, {...state.tank[0], diet:["Z","flat"]});
        Object.assign(b, {dir:0, speed:40, w:45, scale:0.3});
        const paint = (from,to) => paintFoodSection(
          {...foodBrush,texture:"flat",x:from,y:300,width:16},to,300);
        paint(180,500);
        paint(800,880);
        const first = dietTarget(b);
        const stable = dietTarget(b) === first;
        eraseFood(first.x,first.y,first.x,first.y,3);
        const replacement = dietTarget(b);
        const retargeted = replacement !== first && bitePointExists(replacement);

        const letter = {letter:"Z",x:460,y:200};
        state.food.push(letter);
        const priority = dietTarget(b) === letter;
        let deviation = 0;
        for (let i=0; i<600 && state.food.includes(letter); i++) {
          advance(b,0.04);
          deviation = Math.max(deviation,Math.abs(b.y-200));
        }
        const ateLetter = !state.food.includes(letter);

        const bites = [];
        for (let i=0; i<10000 && bites.length<12; i++) {
          const target = dietTarget(b);
          advance(b,0.05);
          if (target && !bitePointExists(target)) bites.push(target.x);
        }
        foodPages.clear();
        state.food.push({letter:"B",x:b.x+1,y:b.y});
        const before = [b.x,b.y,b.dir];
        for (let i=0; i<150; i++) advance(b,0.05);
        return {stable,retargeted,priority,ateLetter,deviation,bites,before,
          after:[b.x,b.y,b.dir],idle:b.idleTime !== null};
      } finally {
        Math.random = originalRandom;
      }
    });
    assert.ok(result.stable && result.retargeted && result.priority && result.ateLetter);
    assert.ok(result.deviation > 3);
    assert.equal(result.bites.length,12);
    assert.ok(Math.min(...result.bites)<280 && Math.max(...result.bites)>420);
    assert.ok(result.bites.every(x => x<510));
    assert.deepEqual(result.after,result.before);
    assert.ok(result.idle);
  }, path.resolve(__dirname,"../game")));
