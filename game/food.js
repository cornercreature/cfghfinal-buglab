"use strict";
const foodBrush = { texture: "alphabet", width: 24, pixelSize: 8, pixelColor: "#171717", pencilWidth: 3, pencilLightness: 13, metalTint: "#ffffff", markerColor: "#a05bc1", reflectivity: 100, surfaceRise: 50, colors: ["#dc33ff", "#1745ff", "#00e5c3", "#ffe634", "#ff513b"] };

function createFoodTile(tx, ty) {
  // The halo supplies neighboring pixels for the metal reflection at tile edges.
  const pad = 96, size = worldTileSize + 2 * pad, ox = tx-pad, oy = ty-pad;
  const foodCanvas = document.createElement("canvas");
  const foodInk = foodCanvas.getContext("2d", { willReadFrequently: true });
  foodCanvas.width = foodCanvas.height = size;
  const { markerInk, markerLayer, paintMarker, clearMarkerPath } = createMarkerLayer(size, markFoodTiles);
  let metal;
  const tileWidth = 24;
  const foodTiles = new Map();
  const dirtyFoodTiles = new Map();


  function markFoodTiles(left, top, right, bottom) {
    for (
      let y = Math.max(0, Math.floor(top / tileWidth)) * tileWidth;
      y < Math.min(bottom, foodCanvas.height);
      y += tileWidth
    ) {
      for (
        let x = Math.max(0, Math.floor(left / tileWidth)) * tileWidth;
        x < Math.min(right, foodCanvas.width);
        x += tileWidth
      ) {
        dirtyFoodTiles.set(x + "," + y, { x, y });
      }
    }
  }
  function syncFoodTiles() {
    for (const [key, { x, y }] of dirtyFoodTiles) {
      const pixels = foodInk.getImageData(x, y, tileWidth, tileWidth).data;
      const metalPixels = metal ? metal.metalInk.getImageData(x,y,tileWidth,tileWidth).data : null;
      const marker = markerInk.getImageData(x, y, tileWidth, tileWidth).data;
      const edible = [];
      for (let i = 0; i < pixels.length / 4; i++)
        if (pixels[i * 4 + 3] > 0 || metalPixels?.[i*4+3] > 0 || marker?.[i*4+3] > 0) edible.push(i);
      if (edible.length) foodTiles.set(key, { x, y, edible });
      else foodTiles.delete(key);
    }
    dirtyFoodTiles.clear();
  }
  function flatMark(ax, ay, x, y, r, color) {
    metal?.cutMetal(ax,ay,x,y,r);
    const path = new Path2D();
    const dot = ax === x && ay === y;
    if (dot) path.arc(x, y, r, 0, Math.PI * 2);
    else {
      path.moveTo(ax, ay);
      path.lineTo(x, y);
    }
    foodInk.save();
    foodInk.globalCompositeOperation = color ? "source-over" : "destination-out";
    foodInk.fillStyle = foodInk.strokeStyle = color || "black";
    foodInk.lineWidth = 2 * r;
    foodInk.lineCap = "round";
    if (dot) foodInk.fill(path);
    else foodInk.stroke(path);
    foodInk.restore();
    clearMarkerPath(path, dot ? 0 : 2 * r);
    markFoodTiles(
      Math.min(x, ax) - r - 1,
      Math.min(y, ay) - r - 1,
      Math.max(x, ax) + r + 1,
      Math.max(y, ay) + r + 1,
    );
  }
  // Each short section blends from edge to edge. Turning the normal gradually
  // keeps the color bands continuous as the pointer rounds a corner.
  function paintRibbon(stroke, x, y) {
    const dx = x - stroke.x, dy = y - stroke.y;
    const length = Math.hypot(dx, dy), radius = stroke.width / 2;
    const heading = length ? Math.atan2(dy, dx) : Math.PI / 2;
    const previous = stroke.heading ?? heading;
    const turn = Math.atan2(Math.sin(heading - previous), Math.cos(heading - previous));
    const blendLength = Math.min(length, radius * Math.abs(turn));
    const sections = Math.max(1, Math.ceil(Math.abs(turn) / .09));
    function section(ax, ay, bx, by, angle) {
      const nx = Math.sin(angle) * radius, ny = -Math.cos(angle) * radius;
      const grad = foodInk.createLinearGradient(bx - nx, by - ny, bx + nx, by + ny);
      stroke.colors.forEach((color,i) => grad.addColorStop(.05 + .9*i/(stroke.colors.length-1),color));
      flatMark(ax,ay,bx,by,radius,grad);
    }
    let ax = stroke.x, ay = stroke.y;
    if(length && blendLength > 0){
      for(let i=1;i<=sections;i++){
        const t=i/sections, f=t*blendLength/length;
        const bx=stroke.x+dx*f, by=stroke.y+dy*f;
        section(ax,ay,bx,by,previous+turn*t);
        ax=bx;ay=by;
      }
    }
    if(!length || ax!==x || ay!==y) section(ax,ay,x,y,heading);
    if(length) stroke.heading=heading;
  }
  // Each step fills one whole grid cell. Interpolate between pointer samples
  // so a quick drag has the same connected staircase as a slow one.
  function paintPixel(stroke, x, y) {
    const size = stroke.pixelSize;
    const column = Math.floor((x + ox) / size);
    const row = Math.floor((y + oy) / size);
    const previous = stroke.pixelCell;
    const startColumn = previous?.column ?? Math.floor((stroke.x + ox) / size);
    const startRow = previous?.row ?? Math.floor((stroke.y + oy) / size);
    const dx = column - startColumn, dy = row - startRow;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    markerInk.fillStyle = stroke.pixelColor;
    for (let i = previous ? 1 : 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      const left = Math.round(startColumn + dx * t) * size - ox;
      const top = Math.round(startRow + dy * t) * size - oy;
      markerInk.fillRect(left, top, size, size);
      markFoodTiles(left, top, left + size, top + size);
    }
    stroke.pixelCell = { column, row };
  }
  function nearestFlatFood(x, y, maxDistance) {
    syncFoodTiles();
    let best = maxDistance * maxDistance,
      target = null;
    for (const tile of foodTiles.values()) {
      const dx = x - clamp(x, tile.x, tile.x + tileWidth),
        dy = y - clamp(y, tile.y, tile.y + tileWidth);
      if (dx * dx + dy * dy >= best) continue;
      for (const i of tile.edible) {
        const px = tile.x + (i % tileWidth) + 0.5,
          py = tile.y + Math.floor(i / tileWidth) + 0.5;
        if (px < pad || py < pad || px >= size-pad || py >= size-pad) continue;
        const d = (px - x) ** 2 + (py - y) ** 2;
        if (d < best) {
          best = d;
          target = { x: px, y: py, flat: true };
        }
      }
    }
    return target;
  }

  return {
    x: tx, y: ty,
    paint(stroke, x, y) {
      const local = {...stroke, x:stroke.x-ox, y:stroke.y-oy};
      x -= ox; y -= oy;
      if (local.texture === "metal") {
        metal ??= createMetalLayer(size, clearMarkerPath, markFoodTiles);
        metal.paintMetal(local,x,y);
      } else if (local.texture === "marker") paintMarker(local,x,y);
      else if (local.texture === "pixel") paintPixel(local,x,y);
      else if (local.texture === "pencil") paintPencil(local,x,y,markerInk,markFoodTiles);
      else paintRibbon(local,x,y);
      return local;
    },
    erase(ax,ay,x,y,r) { flatMark(ax-ox,ay-oy,x-ox,y-oy,r,null); },
    nearest(x,y,limit) {
      const p = nearestFlatFood(x-ox,y-oy,limit);
      return p && {...p, x:p.x+ox, y:p.y+oy};
    },
    draw(c) {
      const draw = layer => c.drawImage(layer,pad,pad,worldTileSize,worldTileSize,tx,ty,worldTileSize,worldTileSize);
      draw(foodCanvas);
      if (metal) {metal.flushChrome(); draw(metal.metalSurface);}
      draw(markerLayer);
    },
  };
}

const foodPages = new Map();
function nearestFlatFood(x,y,limit) {
  let best = null;
  for (const tile of foodPages.values()) {
    if (Math.hypot(x-clamp(x,tile.x,tile.x+worldTileSize), y-clamp(y,tile.y,tile.y+worldTileSize)) >= limit) continue;
    const p = tile.nearest(x,y,limit);
    if (p) {best=p; limit=Math.hypot(p.x-x,p.y-y);}
  }
  return best;
}
function eraseFood(ax,ay,x,y,r) {
  visitTiles(foodPages,ax,ay,x,y,r+96,null,tile=>tile.erase(ax,ay,x,y,r));
}
function paintFoodSection(stroke,x,y) {
  const pad = Math.max(stroke.width,stroke.pencilWidth,stroke.pixelSize)+96;
  let next;
  visitTiles(foodPages,stroke.x,stroke.y,x,y,pad,createFoodTile,tile=>{
    const sample = {...stroke, pencil:stroke.pencil && {...stroke.pencil}};
    next = tile.paint(sample,x,y);
  });
  for(const key of ["distance","heading","pencil","pixelCell","markerRGB"]) stroke[key]=next[key];
}

function setupFoodPanel(el) {
  const flat = el.querySelector("#flatControls"),
    wheel = el.querySelector(".food-wheel");
  const picker = el.querySelector("#foodColor");
  const value = el.querySelector("#foodValue");
  let selected = 0;
  const swatches=el.querySelector(".palette-swatches");
  let hue = 238,
    saturation = 1;
  function refreshPalette() {
    swatches.replaceChildren();
    foodBrush.colors.forEach((color,i)=>{
      const btn=document.createElement("button");
      btn.type="button";btn.className="food-swatch";btn.style.backgroundColor=color;
      btn.setAttribute("aria-label","Color "+(i+1));btn.setAttribute("aria-pressed",String(i===selected));
      btn.onclick=()=>{selected=i;loadColor();swatches.children[i].focus();};
      swatches.append(btn);
    });
    el.querySelector("#blendSample").style.backgroundImage="linear-gradient(to right,"+foodBrush.colors.join(",")+")";
    el.querySelector("#addStop").disabled=foodBrush.colors.length>=5;
    el.querySelector("#removeStop").disabled=foodBrush.colors.length<=2;
  }
  el.querySelector("#removeStop").onclick=()=>{
    if(foodBrush.colors.length<=2)return;
    foodBrush.colors.splice(selected,1);selected=Math.min(selected,foodBrush.colors.length-1);loadColor();
  };
  el.querySelector("#addStop").onclick=()=>{
    if(foodBrush.colors.length>=5)return;
    const next=["#ffd538","#32e9bd","#ff6142","#734cff","#51bdff","#ff8adb"].find(c=>!foodBrush.colors.includes(c));
    foodBrush.colors.splice(++selected,0,next);loadColor();
  };
  function setWheel(exact) {
    const v = value.valueAsNumber / 100;
    const channel = (n) => {
      const k = (n + hue / 60) % 6;
      return Math.round(
        255 * v * (1 - saturation * Math.max(0, Math.min(k, 4 - k, 1))),
      )
        .toString(16)
        .padStart(2, "0");
    };
    foodBrush.colors[selected] = exact ?? "#" + [5, 3, 1].map(channel).join("");
    picker.value = foodBrush.colors[selected];
    refreshPalette();
    value.previousElementSibling.value = value.value + "%";
    wheel.style.setProperty("--shade", 1 - v);
    const rad = (hue * Math.PI) / 180;
    wheel.style.setProperty("--x", 50 + 50 * saturation * Math.sin(rad) + "%");
    wheel.style.setProperty("--y", 50 - 50 * saturation * Math.cos(rad) + "%");
  }
  function pick(e) {
    const rect = wheel.getBoundingClientRect(),
      dx = e.clientX - rect.left - rect.width / 2,
      dy = e.clientY - rect.top - rect.height / 2;
    hue = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    saturation = Math.min(1, (2 * Math.hypot(dx, dy)) / rect.width);
    setWheel();
  }
  wheel.onpointerdown = (e) => {
    wheel.setPointerCapture(e.pointerId);
    pick(e);
  };
  wheel.onpointermove = (e) => {
    if (wheel.hasPointerCapture(e.pointerId)) pick(e);
  };
  value.oninput = () => setWheel();
  function loadColor() {
    const exact = foodBrush.colors[selected];
    const [r, g, b] = exact
      .slice(1)
      .match(/../g)
      .map((s) => parseInt(s, 16) / 255);
    const max = Math.max(r, g, b),
      d = max - Math.min(r, g, b);
    if (d)
      hue =
        ((max === r
          ? (g - b) / d
          : max === g
            ? 2 + (b - r) / d
            : 4 + (r - g) / d) *
          60 +
          360) %
        360;
    saturation = max ? d / max : 0;
    value.value = Math.round(max * 100);
    setWheel(exact);
  }
  picker.oninput=()=>{foodBrush.colors[selected]=picker.value;loadColor();};
  loadColor();
  const markerColor = el.querySelector("#markerColor");
  markerColor.oninput = () => { foodBrush.markerColor = markerColor.value; };
  const pixelColor = el.querySelector("#pixelColor");
  pixelColor.oninput = () => { foodBrush.pixelColor = pixelColor.value; };
  const metalTint=el.querySelector("#metalTint");
  metalTint.oninput=()=>{foodBrush.metalTint=metalTint.value;};
  for (const input of el.querySelectorAll(
    "input[type=range]:not(#foodValue)",
  )) {
    input.oninput = () => {
      input.previousElementSibling.value = input.value + (["foodWidth", "pixelSize"].includes(input.id) ? " px" : "%");
      if (input.id === "pixelSize") foodBrush.pixelSize = input.valueAsNumber;
      if (input.id === "pencilLightness") foodBrush.pencilLightness = input.valueAsNumber;
      if(input.id==="reflectivity")foodBrush.reflectivity=input.valueAsNumber;
      if(input.id==="surfaceRise")foodBrush.surfaceRise=input.valueAsNumber;
      if (input.id === "foodWidth") {
        if (foodBrush.texture === "pencil") foodBrush.pencilWidth = input.valueAsNumber;
        else foodBrush.width = input.valueAsNumber;
      }
    };
  }
  for (const button of el.querySelectorAll("[data-texture]"))
    button.onclick = () => {
      foodBrush.texture = button.dataset.texture;
      for (const choice of el.querySelectorAll("[data-texture]"))
        choice.setAttribute("aria-pressed", String(choice === button));
      const pencil = foodBrush.texture === "pencil";
      const width = el.querySelector("#foodWidth");
      const pixel = foodBrush.texture === "pixel";
      width.closest("label").hidden = pixel;
      el.querySelector("#pixelFinish").hidden = !pixel;
      width.min = pencil ? 1 : 4;
      width.value = pencil ? foodBrush.pencilWidth : foodBrush.width;
      width.previousElementSibling.value = width.value + " px";
      flat.hidden = foodBrush.texture === "alphabet";
      el.querySelector("#pencilFinish").hidden = !pencil;
      el.querySelector("#markerFinish").hidden = foodBrush.texture !== "marker";
      el.querySelector("#metalFinish").hidden = foodBrush.texture !== "metal";
      el.querySelector("#blendEditor").hidden = foodBrush.texture !== "flat";
      el.querySelector("#foodSpacing").hidden = !flat.hidden;
      fitWindow(el);
    };
}
