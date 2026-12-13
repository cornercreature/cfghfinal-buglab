const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { runCheck, openPlateTools } = require("./browser.cjs");

test("downloaded PNGs show the spider or reveal its intact trail and food", () =>
  runCheck(async (browser,url) => {
    const page = await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:2});
    await page.goto(url);
    await openPlateTools(page,"photo");
    const panel=page.getByRole("dialog",{name:"Download",exact:true});
    const toggle=panel.getByLabel("Show spiders in download");
    assert(await toggle.isChecked());
    await page.evaluate(()=>{
      Object.assign(camera,{x:20,y:30,zoom:.5});
      const b=spawn(200,200,{shape:"ellipse",w:70,h:90,color:"#ff8800",diet:["metal"]});
      Object.assign(b,{scale:.6,dir:0});
      state.selected=b;
      const tile=trailPages.get("0,0");
      tile.ink.fillStyle="#3366cc";
      tile.ink.fillRect(120,120,160,160);
      state.food.push({x:200,y:200,letter:"A",fontSize:21});
    });
    async function download() {
      const pending=page.waitForEvent("download");
      await panel.getByRole("button",{name:"Download PNG"}).click();
      const file=await pending;
      assert.match(file.suggestedFilename(),/\.png$/);
      return fs.readFile(await file.path(),"base64");
    }
    const shown=await download();
    await toggle.uncheck();
    await panel.getByLabel("Close window").click();
    const icon=page.getByRole("button",{name:"Download",exact:true});
    await icon.click();
    await icon.click();
    assert(await toggle.evaluate(el=>document.activeElement===el && !el.checked));
    const hidden=await download();
    const result=await page.evaluate(async ([a,b])=>{
      async function pixels(encoded) {
        const img=new Image();
        img.src="data:image/png;base64,"+encoded;
        await img.decode();
        if(img.width!==scene.width || img.height!==scene.height) throw Error("PNG size changed");
        const canvas=document.createElement("canvas");
        canvas.width=img.width; canvas.height=img.height;
        const ctx=canvas.getContext("2d");
        ctx.drawImage(img,0,0);
        return ctx.getImageData(104,94,152,152).data;
      }
      const [on,off]=await Promise.all([pixels(a),pixels(b)]);
      let changes=0, food=0;
      for(let i=0;i<off.length;i+=4){
        if(on[i]!==off[i] || on[i+1]!==off[i+1] || on[i+2]!==off[i+2]) changes++;
        // Every hidden pixel here is either the blue trail or blue letter ink over it.
        if(off[i]>51 || off[i+1]>102 || off[i+2]<204 || off[i+3]!==255) throw Error("Gap in trail");
        if(off[i]<51) food++;
      }
      return {changes,food,selected:state.selected===state.bugs[0],visible:hitBug(200,200)===state.selected};
    },[shown,hidden]);
    assert(result.changes>100 && result.food>0 && result.selected && result.visible);
  },path.resolve(__dirname,"../game")));
