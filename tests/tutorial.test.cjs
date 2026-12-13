const {test} = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {runCheck} = require("./browser.cjs");

test("first visit, live tutorial actions, step windows and replay", () =>
  runCheck(async (browser,url) => {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(url);
    const card = page.locator("#tutorial"), next = card.locator("#tutorialNext");
    async function check(title,panels) {
      await card.waitFor();
      assert.equal(await card.locator("h2").textContent(),title);
      assert(await next.isDisabled());
      assert.deepEqual(await page.locator(".window:visible").evaluateAll(els =>
        els.map(el => el.dataset.name).sort()), panels.sort());
    }
    async function spiderPoint() {
      return page.evaluate(()=>{
        const b=state.bugs[0], p=pose(b);
        if(hitBug(p.x,p.y)===b) return [(p.x-camera.x)*camera.zoom,(p.y-camera.y)*camera.zoom];
        for(let j=-30;j<=30;j+=2) for(let i=-30;i<=30;i+=2) {
          const x=p.x+i,y=p.y+j;
          if(hitBug(x,y)===b) return [(x-camera.x)*camera.zoom,(y-camera.y)*camera.zoom];
        }
        throw Error("No visible spider pixels");
      });
    }
    await check("Lab & Tank",["lab","tank"]);
    await page.locator(".tank-pick").nth(1).click();
    assert(await next.isDisabled());
    await page.mouse.click(810,525);
    await next.click();
    await check("Select",["diet","color"]);
    assert.equal(await card.locator("#tutorialCopy").textContent(),"click bug to select");
    await page.mouse.click(...await spiderPoint());
    await next.click();
    await check("Food",["food","diet"]);
    await page.mouse.click(220,420);
    await next.click();
    await check("Navigate canvas",[]);
    await page.locator("#zoomOut").click();
    await next.click();
    await check("Pick up & damage",[]);
    const [x,y]=await spiderPoint();
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.waitForTimeout(465);
    await page.mouse.move(x+20,y+10);
    await page.waitForFunction(()=>state.hold?.hits===1);
    await page.mouse.up();
    await next.click();
    await check("Essential oil",[]);
    assert.equal(await card.locator("#tutorialProgress").textContent(),"6 of 7");
    await page.mouse.move(500,490);
    await page.mouse.down();await page.mouse.move(540,490);await page.mouse.up();
    await next.click();
    await check("Reset & photography",["photo"]);
    const download = page.waitForEvent("download");
    await page.getByRole("button",{name:"Download PNG"}).click();
    await download;
    await next.click();
    assert(await card.isHidden());
    await page.reload();
    await page.waitForFunction(()=>state.ready);
    assert(await card.isHidden());
    assert.equal(await page.locator(".window:visible").count(),0);
    await page.getByRole("button",{name:"Help",exact:true}).click();
    await page.getByRole("button",{name:"follow tutorial"}).click();
    await check("Lab & Tank",["lab","tank"]);
    await page.locator(".tank-pick").first().click();
    await page.mouse.click(810,525);
    await next.click();
    await card.getByRole("button",{name:"Back"}).click();
    await check("Lab & Tank",["lab","tank"]);
    await card.getByRole("button",{name:"Skip tutorial"}).click();
    assert.equal(await page.locator(".window:visible").count(),0);
    assert(await card.isHidden());
    assert.deepEqual(errors,[]);
  },path.resolve(__dirname,"../game")));
