const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { runCheck, openPlateTools } = require("./browser.cjs");

test("exported starter set reopens in the editor and supplies game births", () =>
  runCheck(async (browser, url) => {
    const editor = await browser.newPage();
    await editor.goto(url + "/starter-editor.html");
    await editor.getByRole("button", {name:"Starter 3", exact:true}).click();
    await editor.getByRole("button", {name:"Rectangle", exact:true}).click();
    await editor.getByLabel("Bug name").fill("Ink & Ivy");
    assert.equal(await editor.locator("#slot-title").textContent(), "Ink & Ivy");
    await editor.getByLabel("Hex color").fill("#123456");
    await editor.getByLabel("Width", {exact:true}).press("End");
    async function choose(field, option) {
      await editor.getByRole("combobox", {name:field, exact:true}).click();
      await editor.getByRole("option", {name:option, exact:true}).click();
    }
    await choose("Food preference at rank 1", "Single digit");
    await choose("Digit at rank 1", "9");
    await choose("Food preference at rank 2", "Digit range");
    await choose("Last digit at rank 2", "4");
    await editor.getByRole("button", {name:"Starter 4", exact:true}).click();
    await editor.getByLabel("Random at birth", {exact:true}).check();
    await editor.getByRole("button", {name:"Randomize", exact:true}).click();
    const downloading = editor.waitForEvent("download");
    await editor.getByRole("button", {name:"Export six starters"}).click();
    const download = await downloading;
    assert.equal(download.suggestedFilename(), "starter-bugs.js");
    const file = await fs.readFile(await download.path());
    await editor.reload();
    await editor.locator("#set-file").setInputFiles({name:"starter-bugs.js",mimeType:"text/javascript",buffer:file});
    await editor.getByRole("button", {name:"Ink & Ivy", exact:true}).click();
    assert.equal(await editor.getByLabel("Bug name").inputValue(), "Ink & Ivy");
    assert.equal(await editor.getByLabel("Hex color").inputValue(), "#123456");
    await editor.waitForFunction(() => document.querySelector("#preview").getContext("2d").getImageData(0,0,300,150).data.some(v=>v));

    const game = await browser.newPage();
    await game.route("**/starter-bugs.js", route => route.fulfill({body:file,contentType:"text/javascript"}));
    await game.goto(url);
    await openPlateTools(game,"tank");
    await game.getByRole("button", {name:"Select Ink & Ivy",exact:true}).click();
    await game.mouse.click(620, 210);
    assert.deepEqual(await game.evaluate(() => {
      const {shape,w,color,diet} = state.bugs[0];
      return [shape,w,color,diet];
    }), ["rectangle",260,"#123456",["9","0-4"]]);
    assert.deepEqual(await game.evaluate(() => {
      const bug = state.bugs[0];
      state.food = ["A","2","9"].map((letter,i)=>({letter,x:bug.x+i+1,y:bug.y}));
      const first = dietTarget(bug).letter;
      state.food.pop();
      return [first, dietTarget(bug).letter];
    }), ["9","2"]);
    await game.getByRole("button", {name:"Select starter 4",exact:true}).click();
    assert(await game.evaluate(() => {
      const bugs = Array.from({length:12}, () => spawn(400,400));
      return bugs.every(b => Array.isArray(b.diet) && validDiet(b.diet)) &&
        new Set(bugs.map(b => b.color)).size > 1 && new Set(bugs.map(b => JSON.stringify(b.diet))).size > 1;
    }));
  }, path.resolve(__dirname, "../game")));
