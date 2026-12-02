"use strict";

// Keep translucent ink above the other food so chrome shows through a fresh pass.
const markerLayer = document.createElement("canvas");
const markerInk = markerLayer.getContext("2d", { willReadFrequently: true });
let markerUsed = false;

function resizeMarker(width, height) {
  const copy = markerUsed ? document.createElement("canvas") : null;
  if (copy) {
    copy.width = markerLayer.width;
    copy.height = markerLayer.height;
    copy.getContext("2d").drawImage(markerLayer, 0, 0);
  }
  markerLayer.width = width;
  markerLayer.height = height;
  if (copy) markerInk.drawImage(copy, 0, 0);
}

function clearMarker() {
  markerInk.clearRect(0, 0, markerLayer.width, markerLayer.height);
  markerUsed = false;
}

function clearMarkerPath(path, width) {
  if (!markerUsed) return;
  markerInk.save();
  markerInk.globalCompositeOperation = "destination-out";
  if (width) {
    markerInk.lineWidth = width;
    markerInk.lineCap = "round";
    markerInk.stroke(path);
  } else markerInk.fill(path);
  markerInk.restore();
}

// A paper-grain tile modulates pigment density. Neighboring pixels share
// small dry patches, with finer tooth visible inside each patch.
const markerGrain = new Float32Array(128 * 128);
{
  const noise = Float32Array.from(markerGrain, () => Math.random());
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const sample = (dx, dy) => noise[((y + dy) & 127) * 128 + ((x + dx) & 127)];
      const tooth = sample(0, 0);
      const patch = (tooth + sample(1, 0) + sample(0, 1) + sample(1, 1)) / 4;
      markerGrain[y * 128 + x] = 0.61 + (tooth - 0.5) * 0.13
        + (patch - 0.5) * 0.22 - (patch < 0.31 ? 0.09 : 0);
    }
  }
}

function markerSection(ax, ay, x, y, radius, color, firstDab) {
  const left = Math.max(0, Math.floor(Math.min(ax, x) - radius - 1));
  const top = Math.max(0, Math.floor(Math.min(ay, y) - radius - 1));
  const right = Math.min(markerLayer.width, Math.ceil(Math.max(ax, x) + radius + 1));
  const bottom = Math.min(markerLayer.height, Math.ceil(Math.max(ay, y) + radius + 1));
  if (left >= right || top >= bottom) return;
  const pixels = markerInk.getImageData(left, top, right - left, bottom - top);
  const data = pixels.data;
  const dx = x - ax, dy = y - ay, length2 = dx * dx + dy * dy;
  const outer = radius + 0.5, inner2 = (radius - 0.5) ** 2;
  for (let py = top; py < bottom; py++) {
    for (let px = left; px < right; px++) {
      const u = px + 0.5 - ax, v = py + 0.5 - ay;
      const start2 = u * u + v * v;
      if (!firstDab && start2 <= inner2) continue;
      const t = length2 ? Math.max(0, Math.min(1, (u * dx + v * dy) / length2)) : 0;
      const dist2 = (u - t * dx) ** 2 + (v - t * dy) ** 2;
      if (dist2 >= outer * outer) continue;
      const coverage = Math.min(1, outer - Math.sqrt(dist2));
      const previous = firstDab ? 0 : Math.max(0, outer - Math.sqrt(start2));
      if (coverage <= previous) continue;
      const density = markerGrain[(py & 127) * 128 + (px & 127)];
      // Deposit only newly swept coverage. A slow drag stays even, while
      // returning to a pixel after the nib leaves deposits a fresh layer.
      const alpha = density * (coverage - previous) / (1 - density * previous);
      const k = ((py - top) * pixels.width + px - left) * 4;
      const underneath = (data[k + 3] / 255) * (1 - alpha);
      const combined = alpha + underneath;
      for (let c = 0; c < 3; c++) {
        data[k + c] = (color[c] * alpha + data[k + c] * underneath) / combined;
      }
      data[k + 3] = combined * 255;
    }
  }
  markerInk.putImageData(pixels, left, top);
  markFoodTiles(left, top, right, bottom);
}

function paintMarker(stroke, x, y) {
  if (!stroke.markerRGB) {
    stroke.markerRGB = stroke.markerColor.slice(1).match(/../g).map(hex => parseInt(hex, 16));
  }
  const dx = x - stroke.x, dy = y - stroke.y;
  const length = Math.hypot(dx, dy);
  // Bound the pixel buffer for long, diagonal pointer movements.
  const sections = Math.max(1, Math.ceil(length / Math.max(32, stroke.width)));
  let ax = stroke.x, ay = stroke.y;
  for (let i = 1; i <= sections; i++) {
    const bx = stroke.x + dx * i / sections, by = stroke.y + dy * i / sections;
    markerSection(ax, ay, bx, by, stroke.width / 2, stroke.markerRGB, length === 0);
    ax = bx;
    ay = by;
  }
  markerUsed = true;
}
