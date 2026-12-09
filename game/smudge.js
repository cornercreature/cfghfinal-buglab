"use strict";
// A low-resolution pigment map accompanies each ink tile. Colors and owners are
// sampled in world coordinates so pickup is independent of zoom and tile edges.
const pigmentStep = 2;
const pigmentRows = worldTileSize / pigmentStep;
const streakBands = 9;

function visitPigmentCells(tile, x, y, rx, ry, visit) {
  const first = (center, radius, origin) => Math.max(0, Math.ceil((center-radius-origin)/pigmentStep-.5));
  const last = (center, radius, origin) => Math.min(pigmentRows-1, Math.floor((center+radius-origin)/pigmentStep-.5));
  const left = first(x,rx,tile.x), right = last(x,rx,tile.x);
  const bottom = last(y,ry,tile.y);
  for (let j=first(y,ry,tile.y); j<=bottom; j++) {
    const dy = tile.y+(j+.5)*pigmentStep-y;
    for (let i=left; i<=right; i++) {
      visit(j*pigmentRows+i, tile.x+(i+.5)*pigmentStep-x, dy);
    }
  }
}

// Convert between RGB and artist's red-yellow-blue primaries. Preserve the
// neutral component and chroma so mixing yellow and blue yields green.
function swapPrimaries(channels, toPaint) {
  const white = Math.min(...channels);
  let [red, middle, blue] = channels.map(value => value-white);
  const peak = Math.max(red,middle,blue);
  let result;
  if (toPaint) {
    const yellow = Math.min(red,middle);
    red -= yellow;
    middle -= yellow;
    if (blue && middle) { blue /= 2; middle /= 2; }
    result = [red,yellow+middle,blue+middle];
  } else {
    let green = Math.min(middle,blue);
    middle -= green;
    blue -= green;
    if (blue && green) { blue *= 2; green *= 2; }
    result = [red+middle,green+middle,blue];
  }
  const scale = peak / (Math.max(...result) || 1);
  return result.map(value => white+value*scale);
}
function mixPigment(base, picked, amount) {
  const unpack = color => [color >> 16, color >> 8 & 255, color & 255];
  const a = swapPrimaries(unpack(base),true), b = swapPrimaries(unpack(picked),true);
  const rgb = swapPrimaries(a.map((value,i)=>value+(b[i]-value)*amount),false);
  return rgb.reduce((color,value)=>(color<<8)|Math.round(value),0);
}
function stampTrail(b, x, y, angle, scale, distance) {
  const w=b.w*scale/2, h=b.h*scale/2;
  if (w<=0 || h<=0) return;
  const cos=Math.cos(angle), sin=Math.sin(angle);
  const rx=Math.abs(cos)*w+Math.abs(sin)*h, ry=Math.abs(sin)*w+Math.abs(cos)*h;
  const tiles=[];
  visitTiles(trailPages,x-rx,y-ry,x+rx,y+ry,1,createTrailTile,tile=>tiles.push(tile));
  const bands=b.streaks ??= Array.from({length:streakBands},()=>({remaining:0,color:0}));
  const base=parseInt(b.color.slice(1),16);
  function footprint(tile, visit) {
    visitPigmentCells(tile,x,y,rx,ry,(index,dx,dy)=>{
      const u=(dx*cos+dy*sin)/w, v=(dy*cos-dx*sin)/h;
      if (Math.abs(u)>1 || Math.abs(v)>1 || (b.shape==="ellipse" && u*u+v*v>1)) return;
      visit(index,Math.min(streakBands-1,Math.floor((u+1)*.5*streakBands)));
    });
  }
  for (const band of bands) band.remaining=Math.max(0,band.remaining-distance);
  const reach=1.5*b.h*b.scale;
  for (const tile of tiles) {
    tile.owners ??= new Uint32Array(pigmentRows*pigmentRows);
    tile.colors ??= new Uint32Array(pigmentRows*pigmentRows);
    footprint(tile,(index,lane)=>{
      if (tile.owners[index] && tile.owners[index]!==b.id) {
        bands[lane].remaining=reach;
        bands[lane].color=tile.colors[index];
      }
    });
  }
  const colors=bands.map(band=>band.remaining ? mixPigment(base,band.color,.65*band.remaining/reach) : base);
  for (const tile of tiles) {
    footprint(tile,(index,lane)=>{
      tile.owners[index]=b.id;
      tile.colors[index]=colors[lane];
    });
    const ink=tile.ink;
    ink.save();
    ink.translate(x,y);
    ink.rotate(angle);
    if (bands.some(band=>band.remaining)) {
      const gradient=ink.createLinearGradient(-w,0,w,0);
      colors.forEach((color,i)=>gradient.addColorStop((i+.5)/streakBands,"#"+color.toString(16).padStart(6,"0")));
      ink.fillStyle=gradient;
    } else ink.fillStyle=b.color;
    bodyPath(ink,b.shape,2*w,2*h);
    ink.fill();
    ink.restore();
  }
}
