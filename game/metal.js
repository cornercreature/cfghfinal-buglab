"use strict";

// The mask stores material tint in RGB and edible coverage in alpha.
// Intersecting strokes share one silhouette and therefore one reflective skin.
const metalMask = document.createElement("canvas");
const metalInk = metalMask.getContext("2d", { willReadFrequently: true });
const finishMask = document.createElement("canvas");
const finishInk = finishMask.getContext("2d", { willReadFrequently: true });
const metalSurface = document.createElement("canvas");
const metalDisplay = metalSurface.getContext("2d");
const chromeReach = 50; // largest supported brush radius
let chromeDirty = null,
  metalUsed = false;
function dirtyChrome(left, top, right, bottom) {
  const pad = chromeReach + 5;
  const l = Math.max(0, Math.floor(left - pad)),
    t = Math.max(0, Math.floor(top - pad));
  const r = Math.min(metalMask.width, Math.ceil(right + pad)),
    b = Math.min(metalMask.height, Math.ceil(bottom + pad));
  if (r <= l || b <= t) return;
  if (!chromeDirty) chromeDirty = { l, t, r, b };
  else {
    chromeDirty.l = Math.min(l, chromeDirty.l);
    chromeDirty.r = Math.max(r, chromeDirty.r);
    chromeDirty.t = Math.min(t, chromeDirty.t);
    chromeDirty.b = Math.max(b, chromeDirty.b);
  }
}
function resizeMetal(w, h) {
  const copy = document.createElement("canvas");
  const finishCopy = document.createElement("canvas");
  if (metalUsed) {
    finishCopy.width = finishMask.width;
    finishCopy.height = finishMask.height;
    finishCopy.getContext("2d").drawImage(finishMask, 0, 0);
    copy.width = metalMask.width;
    copy.height = metalMask.height;
    copy.getContext("2d").drawImage(metalMask, 0, 0);
  }
  finishMask.width = metalMask.width = metalSurface.width = w;
  finishMask.height = metalMask.height = metalSurface.height = h;
  chromeDirty = null;
  if (metalUsed) {
    metalInk.drawImage(copy, 0, 0);
    finishInk.drawImage(finishCopy, 0, 0);
    dirtyChrome(0, 0, w, h);
  }
}
function clearMetal() {
  metalInk.clearRect(0, 0, metalMask.width, metalMask.height);
  metalDisplay.clearRect(0, 0, metalSurface.width, metalSurface.height);
  finishInk.clearRect(0, 0, finishMask.width, finishMask.height);
  metalUsed = false;
  chromeDirty = null;
}
function metalStamp(x, y, r, coverMarker = false) {
  const path = new Path2D();
  path.arc(x, y, r, 0, Math.PI * 2);
  metalInk.fill(path);
  finishInk.fill(path);
  if (coverMarker) clearMarkerPath(path, 0);
}
function metalLine(ax, ay, x, y, r, coverMarker = false) {
  const path = new Path2D();
  path.moveTo(ax, ay);
  path.lineTo(x, y);
  for (const ctx of [metalInk, finishInk]) {
    ctx.lineWidth = 2 * r;
    ctx.lineCap = "round";
    ctx.stroke(path);
  }
  if (coverMarker) clearMarkerPath(path, 2 * r);
}
function paintMetal(stroke, x, y) {
  const r = stroke.width / 2,
    dx = x - stroke.x,
    dy = y - stroke.y,
    len = Math.hypot(dx, dy);
  const start = stroke.distance || 0;
  const finish = Math.round(stroke.reflectivity * 2.55);
  metalInk.fillStyle = metalInk.strokeStyle = stroke.metalTint;
  // Store reflectivity in red and surface rise (0–200 percent) in green.
  finishInk.fillStyle =
    finishInk.strokeStyle = `rgb(${finish} ${stroke.surfaceRise} 0)`;
  if (!len) metalStamp(x, y, r, true);
  else if (r <= 17) {
    metalLine(stroke.x, stroke.y, x, y, r, true);
  } else {
    const count = Math.ceil(len / Math.min(3, r * 0.12));
    for (let i = 1; i <= count; i++) {
      const f = i / count,
        d = start + len * f,
        px = stroke.x + dx * f,
        py = stroke.y + dy * f;
      const wave = Math.sin(
        d / (1.05 * r) + 0.55 * Math.sin(d / (2.9 * r)) - 0.9,
      );
      const open = Math.max(0, wave) * Math.min(1, (r - 17) / 12);
      const offset = r * 0.67 * open,
        rr = r - offset;
      for (const side of offset ? [-1, 1] : [0]) {
        const cx = px + side * (dy / len) * offset;
        const cy = py - side * (dx / len) * offset;
        metalStamp(cx, cy, rr, true);
      }
    }
  }
  stroke.distance = start + len;
  metalUsed = true;
  const l = Math.min(x, stroke.x) - r - 1,
    t = Math.min(y, stroke.y) - r - 1;
  const right = Math.max(x, stroke.x) + r + 1,
    bottom = Math.max(y, stroke.y) + r + 1;
  markFoodTiles(l, t, right, bottom);
  dirtyChrome(l, t, right, bottom);
}
function cutMetal(ax, ay, x, y, r) {
  if (!metalUsed) return;
  for (const ctx of [metalInk, finishInk]) {
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
  }
  if (ax === x && ay === y) metalStamp(x, y, r);
  else metalLine(ax, ay, x, y, r);
  metalInk.restore();
  finishInk.restore();
  dirtyChrome(
    Math.min(ax, x) - r,
    Math.min(ay, y) - r,
    Math.max(ax, x) + r,
    Math.max(ay, y) + r,
  );
}
// A small studio reflection map. Cool softboxes and a warm floor reflect
// against dark panels, fixed in plate coordinates as a stroke turns.
let studioMap;
function buildStudioMap() {
  const table = new Uint8ClampedArray(256 * 256 * 3);
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let j = 0; j < 256; j++)
    for (let i = 0; i < 256; i++) {
      const nx = (i - 128) / 128,
        ny = (j - 128) / 128,
        nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const rx = 2 * nx * nz,
        ry = 2 * ny * nz,
        rz = 2 * nz * nz - 1;
      const horizon = ry + 0.18 * rx + 0.1 * rz;
      const sky = 1 - smooth(-0.1, 0.15, horizon);
      const floor = smooth(0.43, 0.68, horizon);
      const box =
        (1 - smooth(0.24, 0.31, Math.abs(rx + 0.32 * rz + 0.32))) *
        (1 - smooth(0.65, 0.77, Math.abs(ry + 0.19)));
      const strip =
        1 - smooth(0.035, 0.072, Math.abs(rx - 0.36 * ry - 0.45 * rz - 0.31));
      const edge = (1 - nz) ** 4;
      const light =
        14 +
        sky * (160 - 40 * rx) +
        floor * (145 + 52 * rz) +
        box * 116 +
        strip * 196 +
        edge * 88;
      const k = (j * 256 + i) * 3;
      table[k] = light + floor * 22 - sky * 10;
      table[k + 1] = light + sky * 2 + floor * 8;
      table[k + 2] = light + sky * 24 - floor * 10;
    }
  return table;
}
function flushChrome() {
  if (!chromeDirty) return;
  const { l, t, r, b } = chromeDirty;
  chromeDirty = null;
  const halo = chromeReach + 6,
    x0 = l - halo,
    y0 = t - halo,
    w = r - l + 2 * halo,
    h = b - t + 2 * halo;
  const mask = metalInk.getImageData(x0, y0, w, h).data;
  const dist = new Float32Array(w * h);
  for (let i = 0; i < dist.length; i++)
    dist[i] = mask[4 * i + 3] < 128 ? 0 : halo;
  // Distance to the nearest silhouette edge, including fresh bite holes.
  const diag = Math.SQRT2;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (dist[i])
        dist[i] = Math.min(
          dist[i],
          dist[i - 1] + 1,
          dist[i - w] + 1,
          dist[i - w - 1] + diag,
          dist[i - w + 1] + diag,
        );
    }
  for (let y = h - 2; y > 0; y--)
    for (let x = w - 2; x > 0; x--) {
      const i = y * w + x;
      if (dist[i])
        dist[i] = Math.min(
          dist[i],
          dist[i + 1] + 1,
          dist[i + w] + 1,
          dist[i + w - 1] + diag,
          dist[i + w + 1] + diag,
        );
    }
  for (let i = 0; i < dist.length; i++) {
    // A common height profile makes junctions one surface even across widths.
    dist[i] = 10 * Math.log1p(dist[i] / 3);
  }
  // Smooth the raster distance field before deriving the surface normals.
  // Two sliding box passes per axis approximate a Gaussian at constant cost.
  const scratch = new Float32Array(dist.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = dist[row] + dist[row + 1] + dist[row + 2];
      for (let x = 0; x < w; x++) {
        scratch[row + x] = sum * 0.2;
        if (x >= 2) sum -= dist[row + x - 2];
        if (x + 3 < w) sum += dist[row + x + 3];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = scratch[x] + scratch[w + x] + scratch[2 * w + x];
      for (let y = 0; y < h; y++) {
        dist[y * w + x] = sum * 0.2;
        if (y >= 2) sum -= scratch[(y - 2) * w + x];
        if (y + 3 < h) sum += scratch[(y + 3) * w + x];
      }
    }
  }
  studioMap ||= buildStudioMap();
  const finishes = finishInk.getImageData(l, t, r - l, b - t).data;
  const out = metalDisplay.createImageData(r - l, b - t);
  for (let y = t; y < b; y++)
    for (let x = l; x < r; x++) {
      const i = (y - y0) * w + x - x0,
        k = ((y - t) * (r - l) + x - l) * 4,
        a = mask[4 * i + 3];
      if (!a) continue;
      const rise = finishes[k + 1] / 100;
      const sx = rise * (
        (dist[i - 1] - dist[i + 1]) * 0.34 + (dist[i - 2] - dist[i + 2]) * 0.08
      );
      const sy = rise * (
        (dist[i - w] - dist[i + w]) * 0.34 +
        (dist[i - 2 * w] - dist[i + 2 * w]) * 0.08
      );
      const inv = 126 / Math.hypot(sx, sy, 1);
      const m =
        (Math.round(128 + sy * inv) * 256 + Math.round(128 + sx * inv)) * 3;
      const gloss = finishes[k] / 255;
      const diffuse =
        145 +
        58 *
          Math.max(-1, Math.min(1, ((1 - 0.42 * sx - 0.58 * sy) * inv) / 126));
      for (let channel = 0; channel < 3; channel++) {
        const tint = mask[4 * i + channel] / 255,
          reflection = studioMap[m + channel];
        // Keep a little neutral light in polished highlights, including on black metal.
        const highlight = gloss * 0.44 * (reflection / 255) ** 4;
        out.data[k + channel] =
          (diffuse * (1 - gloss) + reflection * gloss) * tint +
          reflection * highlight * (1 - tint);
      }
      out.data[k + 3] = a;
    }
  metalDisplay.putImageData(out, l, t);
}
