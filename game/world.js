"use strict";
const camera = { x: 0, y: 0, zoom: 1 };
const worldTileSize = 384;
const trailPages = new Map();

function visitTiles(pages, ax, ay, bx, by, pad, create, visit) {
  const start = n => Math.floor(n / worldTileSize) * worldTileSize;
  for (let y=start(Math.min(ay,by)-pad); y<=Math.max(ay,by)+pad; y+=worldTileSize) {
    for (let x=start(Math.min(ax,bx)-pad); x<=Math.max(ax,bx)+pad; x+=worldTileSize) {
      const key = x+","+y;
      let tile = pages.get(key);
      if (!tile && create) { tile=create(x,y); pages.set(key,tile); }
      if (tile) visit(tile);
    }
  }
}
function createTrailTile(x,y) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=worldTileSize;
  const ink=canvas.getContext("2d");
  ink.translate(-x,-y);
  return {x,y,canvas,ink};
}
function visibleTile(tile) {
  return tile.x+worldTileSize>=camera.x && tile.y+worldTileSize>=camera.y &&
    tile.x<=camera.x+W/camera.zoom && tile.y<=camera.y+H/camera.zoom;
}
function worldPoint(e) {
  return {x:camera.x+e.clientX/camera.zoom,y:camera.y+e.clientY/camera.zoom};
}
function applyCamera(c) {
  c.scale(camera.zoom,camera.zoom);
  c.translate(-camera.x,-camera.y);
}
// Composite neighboring raster tiles against the same backing-pixel boundary.
// Round both ends independently: rounding the width can leave a one-pixel gap.
function drawWorldTile(c, layer, x, y, inset = 0) {
  const scale = DPR * camera.zoom;
  const left = Math.round((x - camera.x) * scale);
  const top = Math.round((y - camera.y) * scale);
  const right = Math.round((x + worldTileSize - camera.x) * scale);
  const bottom = Math.round((y + worldTileSize - camera.y) * scale);
  c.save();
  c.resetTransform();
  c.drawImage(layer, inset, inset, worldTileSize, worldTileSize,
    left, top, right - left, bottom - top);
  c.restore();
}
function zoomAt(x,y,factor) {
  const old=camera.zoom;
  camera.zoom=clamp(old*factor,0.125,1);
  camera.x+=x*(1/old-1/camera.zoom);
  camera.y+=y*(1/old-1/camera.zoom);
  $("zoomValue").textContent=Math.round(camera.zoom*100)+"%";
  if (camera.zoom !== old) tutorialAction("navigate");
}
function setupCamera() {
  const plate=$("plate");
  let space=false, drag=null;
  function cursor() {
    plate.style.cursor=drag?"grabbing":space || $("panTool").ariaPressed==="true"?"grab":"crosshair";
  }
  $("panTool").onclick=e=>{
    const btn=e.currentTarget;
    btn.ariaPressed=String(btn.ariaPressed!=="true");
    cursor();
  };
  $("spiderVisibility").onclick = (event) => {
    state.showSpiders = !state.showSpiders;
    event.currentTarget.textContent = state.showSpiders ? "Hide spiders" : "Show spiders";
  };
  $("zoomIn").onclick=()=>zoomAt(W/2,H/2,1.25);
  $("zoomOut").onclick=()=>zoomAt(W/2,H/2,0.8);
  $("zoomValue").onclick=()=>zoomAt(W/2,H/2,1/camera.zoom);
  $("desktop").addEventListener("wheel",e=>{
    if (e.target !== plate && e.target !== $("desktop")) return;
    e.preventDefault();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?H:1);
    zoomAt(e.clientX,e.clientY,Math.exp(-delta*.002));
  },{passive:false});
  window.addEventListener("keydown",e=>{
    if(e.code!=="Space" || e.target.closest("button,input,select,textarea,.window")) return;
    e.preventDefault(); space=true; cursor();
  });
  window.addEventListener("keyup",e=>{if(e.code==="Space"){space=false;cursor();}});
  window.addEventListener("blur",()=>{drag=null;space=false;cursor();});
  window.addEventListener("pointerdown",e=>{
    if(e.target!==plate || !(e.button===1 || (e.button===0 && (space || $("panTool").ariaPressed==="true")))) return;
    e.stopImmediatePropagation(); e.preventDefault();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    plate.setPointerCapture(e.pointerId); cursor();
  },true);
  plate.addEventListener("pointermove",e=>{
    if(drag?.id!==e.pointerId) return;
    camera.x+=(drag.x-e.clientX)/camera.zoom;
    camera.y+=(drag.y-e.clientY)/camera.zoom;
    if (drag.x !== e.clientX || drag.y !== e.clientY) tutorialAction("navigate");
    drag.x=e.clientX;drag.y=e.clientY;
  });
  plate.addEventListener("lostpointercapture",()=>{drag=null;cursor();});
}
