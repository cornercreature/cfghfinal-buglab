"use strict";

// Each occupied tile keeps its edible pixels, so bites and oil can cut the
// middle of any stroke without leaving invisible targets behind.
const foodCanvas = document.createElement("canvas");
const foodInk = foodCanvas.getContext("2d", { willReadFrequently: true });
const tileWidth = 24;
const foodTiles = new Map();
const dirtyFoodTiles = new Map();
const foodBrush = { texture: "alphabet", width: 24, color: "#0009ff" };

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
    const metal = metalUsed ? metalInk.getImageData(x,y,tileWidth,tileWidth).data : null;
    const edible = [];
    for (let i = 0; i < pixels.length / 4; i++)
      if (pixels[i * 4 + 3] > 0 || metal?.[i*4+3] > 0) edible.push(i);
    if (edible.length) foodTiles.set(key, { x, y, edible });
    else foodTiles.delete(key);
  }
  dirtyFoodTiles.clear();
}
function resizeFood(w, h) {
  const old = document.createElement("canvas");
  old.width = foodCanvas.width;
  old.height = foodCanvas.height;
  const painted = foodTiles.size || dirtyFoodTiles.size;
  if (painted) old.getContext("2d").drawImage(foodCanvas, 0, 0);
  resizeMetal(w,h);
  foodCanvas.width = w;
  foodCanvas.height = h;
  foodTiles.clear();
  dirtyFoodTiles.clear();
  if (painted) {
    foodInk.drawImage(old, 0, 0);
    markFoodTiles(0, 0, old.width, old.height);
  }
}
function flatMark(ax, ay, x, y, r, color) {
  cutMetal(ax,ay,x,y,r);
  foodInk.save();
  foodInk.globalCompositeOperation = color ? "source-over" : "destination-out";
  foodInk.beginPath();
  if (ax === x && ay === y) {
    foodInk.fillStyle = color || "black";
    foodInk.arc(x, y, r, 0, Math.PI * 2);
    foodInk.fill();
  } else {
    foodInk.strokeStyle = color || "black";
    foodInk.lineWidth = 2 * r;
    foodInk.lineCap = "round";
    foodInk.moveTo(ax, ay);
    foodInk.lineTo(x, y);
    foodInk.stroke();
  }
  foodInk.restore();
  markFoodTiles(
    Math.min(x, ax) - r - 1,
    Math.min(y, ay) - r - 1,
    Math.max(x, ax) + r + 1,
    Math.max(y, ay) + r + 1,
  );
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
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d < best) {
        best = d;
        target = { x: px, y: py, flat: true };
      }
    }
  }
  return target;
}
function setupFoodPanel(el) {
  const flat = el.querySelector("#flatControls"),
    wheel = el.querySelector(".food-wheel");
  const picker = el.querySelector("#foodColor");
  const value = el.querySelector("#foodValue");
  let hue = 238,
    saturation = 1;
  function setWheel() {
    const v = value.valueAsNumber / 100;
    const channel = (n) => {
      const k = (n + hue / 60) % 6;
      return Math.round(
        255 * v * (1 - saturation * Math.max(0, Math.min(k, 4 - k, 1))),
      )
        .toString(16)
        .padStart(2, "0");
    };
    foodBrush.color = "#" + [5, 3, 1].map(channel).join("");
    picker.value = foodBrush.color;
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
  value.oninput = setWheel;
  picker.oninput = () => {
    const [r, g, b] = picker.value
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
    const exact = picker.value;
    setWheel();
    foodBrush.color = picker.value = exact;
  };
  setWheel();
  for (const input of el.querySelectorAll(
    "input[type=range]:not(#foodValue)",
  )) {
    input.oninput = () => {
      input.previousElementSibling.value = input.value + " px";
      if (input.id === "foodWidth") foodBrush.width = input.valueAsNumber;
    };
  }
  for (const button of el.querySelectorAll("[data-texture]"))
    button.onclick = () => {
      foodBrush.texture = button.dataset.texture;
      for (const choice of el.querySelectorAll("[data-texture]"))
        choice.setAttribute("aria-pressed", String(choice === button));
      flat.hidden = foodBrush.texture === "alphabet";
      el.querySelector(".color-row").hidden = foodBrush.texture !== "flat";
      el.querySelector("#foodSpacing").hidden = !flat.hidden;
      fitWindow(el);
    };
}
