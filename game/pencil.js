"use strict";

// Graphite and marker share the translucent food layer, so their marks can
// overlap in either order and use the same bite, eraser, and photo logic.
let graphiteGrain;
let graphiteFinish;
function makeGraphiteGrain() {
  const size = 256;
  const tile = document.createElement("canvas");
  tile.width = tile.height = size;
  const ctx = tile.getContext("2d");
  const pixels = ctx.createImageData(size, size);
  const grain = Float32Array.from({ length: size * size }, () => Math.random());
  const sample = (x, y) => grain[(y & 255) * size + (x & 255)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tooth = sample(x, y);
      const fiber = (sample(x, y - 1) + sample(x, y - 2) + sample(x - 1, y)) / 3;
      const deposit = Math.max(0, tooth * 0.68 + fiber * 0.32 - 0.12);
      const k = (y * size + x) * 4;
      pixels.data[k + 3] = 160 * deposit ** 1.2;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return tile;
}

function graphitePattern(lightness, markerInk) {
  if (graphiteFinish?.lightness === lightness) return graphiteFinish.pattern;
  graphiteGrain ??= makeGraphiteGrain();
  const tile = graphiteGrain.cloneNode();
  const ctx = tile.getContext("2d");
  ctx.drawImage(graphiteGrain, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = `hsl(0 0% ${lightness}%)`;
  ctx.fillRect(0, 0, tile.width, tile.height);
  graphiteFinish = { lightness, pattern: markerInk.createPattern(tile, "repeat") };
  return graphiteFinish.pattern;
}

// Smoothly vary pressure and tip position with distance along the stroke.
function pencilNoise(distance, seed) {
  const i = Math.floor(distance);
  const sample = n => {
    const hash = Math.imul(n ^ seed, 0x45d9f3b);
    return ((Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0) / 0xffffffff) * 2 - 1;
  };
  const t = distance - i;
  return sample(i) + (sample(i + 1) - sample(i)) * t * t * (3 - 2 * t);
}

function paintPencil(stroke, x, y, markerInk, markFoodTiles) {
  const width = stroke.pencilWidth;
  const step = Math.max(0.4, width * 0.12);
  const first = !stroke.pencil;
  if (first) {
    const angle = -0.65 + Math.random() * 0.35;
    stroke.pencil = {
      seed: Math.floor(Math.random() * 0x7fffffff),
      cos: Math.cos(angle),
      sin: Math.sin(angle),
      pattern: graphitePattern(stroke.pencilLightness, markerInk),
      pressure: 0.75 + Math.random() * 0.25,
      distance: 0,
      next: 0,
    };
  }
  const tip = stroke.pencil;
  const dx = x - stroke.x, dy = y - stroke.y;
  const length = Math.hypot(dx, dy);
  const end = tip.distance + length;
  const jitter = Math.min(2.5, 0.35 + width * 0.09);
  markerInk.save();
  markerInk.fillStyle = tip.pattern;
  while (tip.next <= end) {
    const d = tip.next;
    const along = length ? (d - tip.distance) / length : 0;
    const px = stroke.x + dx * along + jitter * pencilNoise(d / 4, tip.seed);
    const py = stroke.y + dy * along + jitter * pencilNoise(d / 5, tip.seed + 1);
    const pressure = tip.pressure * (0.84 + 0.22 * pencilNoise(d / 32, tip.seed + 2));
    const halfWidth = Math.max(0.55, width * (0.38 + 0.16 * pressure));
    const halfDepth = Math.max(0.5, halfWidth * 0.55);
    const ux = halfWidth * tip.cos, uy = halfWidth * tip.sin;
    const vx = -halfDepth * tip.sin, vy = halfDepth * tip.cos;
    // Rotate the rectangular tip in plate coordinates to keep the grain stationary.
    markerInk.globalAlpha = Math.min(1, pressure * (first ? 1.4 : 1));
    markerInk.beginPath();
    markerInk.moveTo(px - ux - vx, py - uy - vy);
    markerInk.lineTo(px + ux - vx, py + uy - vy);
    markerInk.lineTo(px + ux + vx, py + uy + vy);
    markerInk.lineTo(px - ux + vx, py - uy + vy);
    markerInk.closePath();
    markerInk.fill();
    tip.next += step;
  }
  markerInk.restore();
  tip.distance = end;
  const pad = width * 0.65 + jitter + 1;
  markFoodTiles(Math.min(x, stroke.x) - pad, Math.min(y, stroke.y) - pad,
    Math.max(x, stroke.x) + pad, Math.max(y, stroke.y) + pad);
}
