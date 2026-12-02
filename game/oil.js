"use strict";

// Erase the permanent trail layer. Only the collision geometry expires.
let oilSegments = [];
let oilStroke = null;

function closestPoint(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? clamp(((x - ax) * dx + (y - ay) * dy) / lengthSquared, 0, 1) : 0;
  return {x: ax + t * dx, y: ay + t * dy};
}
function applyOil(e, first = false) {
  if (first) oilStroke = {id: e.pointerId, x: e.clientX, y: e.clientY};
  if (!oilStroke || oilStroke.id !== e.pointerId) return;
  const x = clamp(e.clientX, 0, W), y = clamp(e.clientY, 0, H);
  const {x: ax, y: ay} = oilStroke;
  if (!first && ax === x && ay === y) return;
  const r = $("oilSize").valueAsNumber / 2;
  const segment = {ax, ay, x, y, r, expires: performance.now() + 1000 * $("oilTime").valueAsNumber};
  segment.left = Math.min(ax,x) - r;
  segment.right = Math.max(ax,x) + r;
  segment.top = Math.min(ay,y) - r;
  segment.bottom = Math.max(ay,y) + r;
  oilSegments.push(segment);
  oilStroke.x = x;
  oilStroke.y = y;
  paintOil(segment);
  if(foodTiles.size || dirtyFoodTiles.size)flatMark(ax,ay,x,y,r,null);
  state.food = state.food.filter(f => {
    const p = closestPoint(f.x, f.y, ax, ay, x, y);
    return Math.hypot(p.x - f.x, p.y - f.y) > r;
  });
}
function paintOil({ax, ay, x, y, r}) {
  ink.save();
  ink.globalCompositeOperation = "destination-out";
  ink.beginPath();
  if (ax === x && ay === y) {
    ink.arc(x, y, r, 0, 2 * Math.PI);
    ink.fillStyle = "white";
    ink.fill();
  } else {
    ink.moveTo(ax, ay);
    ink.lineTo(x, y);
    ink.strokeStyle = "white";
    ink.lineWidth = r * 2;
    ink.lineCap = "round";
    ink.stroke();
  }
  ink.restore();
}
// Sample long moves too, so even a fast pointer drag cannot jump a fresh stripe.
function oilContact(b, x, y) {
  const dx = x - b.x, dy = y - b.y;
  const bodyRadius = Math.max(b.w, b.h) * b.scale * (now < b.enlargedUntil ? 1 : .5);
  for (const s of oilSegments) {
    const reach = s.r + bodyRadius;
    if (Math.max(x,b.x) < Math.min(s.x,s.ax)-reach || Math.min(x,b.x) > Math.max(s.x,s.ax)+reach ||
        Math.max(y,b.y) < Math.min(s.y,s.ay)-reach || Math.min(y,b.y) > Math.max(s.y,s.ay)+reach) continue;
    const p = closestPoint(b.x,b.y,s.ax,s.ay,s.x,s.y);
    const nx = b.x-p.x, ny = b.y-p.y;
    // Moving away from the closest point is safe, including when oil is laid under a bug.
    if (nx * dx + ny * dy >= 0 && (nx || ny)) continue;
    if (!nx && !ny) continue;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx,dy)/Math.max(1,s.r/2)));
    for(let i=1;i<=steps;i++) {
      const px=b.x+dx*i/steps, py=b.y+dy*i/steps;
      const q=closestPoint(px,py,s.ax,s.ay,s.x,s.y);
      if(Math.hypot(px-q.x,py-q.y)<=reach) return Math.atan2(ny,nx);
    }
  }
  return null;
}
