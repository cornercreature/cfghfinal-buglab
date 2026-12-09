"use strict";
const $ = (id) => document.getElementById(id);
const scene = $("scene"),
  screenCtx = scene.getContext("2d"),
  trailLayer = $("trailLayer"),
  trailCtx = trailLayer.getContext("2d"),
  trail = document.createElement("canvas"),
  ink = trail.getContext("2d");
const state = {
  bugs: [],
  food: [],
  tank: [],
  selected: null,
  hold: null,
  foodMode: false,
  oilMode: false,
  ready: false,
};
const clamp = (v, min, max) => Math.max(min, Math.min(max, v)),
  random = (min, max) => min + Math.random() * (max - min);
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
let W = 0,
  H = 0,
  DPR = 1,
  now = 0,
  last = 0,
  timer = 0,
  nextId = 1;
const plateArt = new Image();
plateArt.src = "assets/cb2f3.svg";
function notify(text, ms = 2000) {
  clearTimeout(timer);
  $("message").textContent = text;
  if (ms)
    timer = setTimeout(() => {
      $("message").textContent = "";
    }, ms);
}
function resizeGame() {
  const w = innerWidth,
    h = innerHeight,
    d = Math.min(devicePixelRatio || 1, 2);
  if (w === W && h === H && d === DPR) return;
  const old = document.createElement("canvas");
  old.width = trail.width;
  old.height = trail.height;
  old.getContext("2d").drawImage(trail, 0, 0);
  const was = DPR;
  resizeFood(w,h);
  W = w;
  H = h;
  DPR = d;
  for (const cv of [scene, trailLayer, trail]) {
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
  }
  ink.setTransform(d, 0, 0, d, 0, 0);
  ink.drawImage(old, 0, 0, old.width / was, old.height / was);
  for (const b of state.bugs) {
    b.prev = null;
    contain(b);
  }
  for (const f of state.food) {
    f.x = clamp(f.x, 10, w - 10);
    f.y = clamp(f.y, 10, h - 10);
  }
  document.querySelectorAll(".window:not([hidden])").forEach(fitWindow);
}
function inOval(x, y) {
  return (
    (((x / W) * 1440 - 726.5) / 675.5) ** 2 +
      (((y / H) * 1024 - 512.491) / 476.13) ** 2 <=
    1
  );
}
function randomColor() {
  const h = Math.random() * 6;
  const i = Math.floor(h),
    f = h - i,
    v = random(0.68, 0.96),
    s = random(0.45, 0.8),
    p = v * (1 - s),
    q = v * (1 - s * f),
    u = v * (1 - s * (1 - f));
  return (
    "#" +
    [
      [v, u, p],
      [q, v, p],
      [p, v, u],
      [p, q, v],
      [u, p, v],
      [v, p, q],
    ][i]
      .map((n) =>
        Math.round(n * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
function specimen(shape = "ellipse", w = 160, h = 160, color = "#080808") {
  return {
    shape,
    w,
    h,
    color,
    action: "default",
    age: 0,
    gait: 0,
    frozenGait: 0,
  };
}
const diets = { vowels: "AEIOU", consonants: "BCDFGHJKLMNPQRSTVWXYZ", "A–J": "ABCDEFGHIJ" };
function assignPreference(varieties = []) {
  const counts = Object.keys(diets).map(group => [group, varieties.filter(v => v.preference === group).length]);
  const fewest = Math.min(...counts.map(([, count]) => count));
  const choices = counts.filter(([, count]) => count === fewest);
  return choices[Math.floor(Math.random() * choices.length)][0];
}
function spawn(x, y, starter = false) {
  if (!inOval(x, y)) return null;
  const v = state.tank[Math.floor(Math.random() * state.tank.length)];
  const b = Object.assign(
    specimen(v?.shape, v?.w, v?.h, randomColor()),
    {
      id: nextId++,
      preference: v?.preference ?? assignPreference(),
      exitHeading: 0,
      x,
      y,
      dir: starter ? -0.97 : random(-Math.PI, Math.PI),
      scale:
        random(tuning.minSize / 100, tuning.maxSize / 100) *
        clamp(Math.min(W / 1080, H / 735), 0.55, 1.24),
      speed: random(24, 46),
      phase: random(0, 12),
      gait: random(0, 0.3),
      injury: 0,
      scarred: false,
      healAt: Infinity,
      prev: null,
    },
  );
  if (!state.food.length && !nearestFlatFood(x, y, Infinity)) updateIdle(b, true, 0);
  contain(b);
  if (oilSegments.some(s => {
    const p = closestPoint(b.x,b.y,s.ax,s.ay,s.x,s.y);
    return Math.hypot(b.x-p.x,b.y-p.y) < s.r + Math.max(b.w,b.h)*b.scale/2;
  })) return null;
  state.bugs.push(b);
  paintTrail(b);
  return b;
}
// Use the animated silhouette for wall contact, including long rectangular bodies.
const boundsCanvas = document.createElement("canvas");
boundsCanvas.width = boundsCanvas.height = 96;
const boundsCtx = boundsCanvas.getContext("2d", { willReadFrequently: true });
function wallLimits(b, a, scale) {
  const tile = spriteTile(b);
  if (b.boundsKey !== b.tileKey) {
    boundsCtx.clearRect(0, 0, 96, 96);
    boundsCtx.drawImage(tile, 0, 0, 96, 96);
    const pixels = boundsCtx.getImageData(0, 0, 96, 96).data;
    b.outline = [];
    for (let y = 0; y < 96; y++) {
      let first = -1,
        last = -1;
      for (let x = 0; x < 96; x++)
        if (pixels[(y * 96 + x) * 4 + 3] > 2) {
          if (first < 0) first = x;
          last = x;
        }
      if (first >= 0)
        for (const x of [first, last])
          b.outline.push([
            ((x + 0.5) * tileSize) / 96 - center,
            ((y + 0.5) * tileSize) / 96 - center,
          ]);
    }
    b.boundsKey = b.tileKey;
  }
  const cos = Math.cos(a) * scale,
    sin = Math.sin(a) * scale;
  let left = 0,
    right = 0,
    top = 0,
    bottom = 0;
  for (const [x, y] of b.outline) {
    const dx = x * cos - y * sin,
      dy = x * sin + y * cos;
    left = Math.min(left, dx);
    right = Math.max(right, dx);
    top = Math.min(top, dy);
    bottom = Math.max(bottom, dy);
  }
  const margin = 10 + (tileSize / 96) * scale * 0.71;
  return {
    left: Math.min(W / 2, margin - left),
    right: Math.max(W / 2, W - margin - right),
    top: Math.min(H / 2, margin - top),
    bottom: Math.max(H / 2, H - margin - bottom),
  };
}
function contain(b) {
  const wall = wallLimits(b, b.dir + Math.PI / 2, b.scale);
  b.x = clamp(b.x, wall.left, wall.right);
  b.y = clamp(b.y, wall.top, wall.bottom);
}
function pose(b) {
  const p = wholePose(b),
    a = b.dir + Math.PI / 2;
  const carried = state.hold?.dragging && state.hold.b === b;
  let motionScale = carried ? 0 : b.scale;
  if (b.carriedFlinch) {
    // Use the authored damage motion, scaled to stay close to the grab point.
    motionScale = Math.min(b.scale * 0.45, 8 / Math.max(1, Math.hypot(p.x, p.y)));
  }
  const x = b.x + motionScale * (p.x * Math.cos(a) - p.y * Math.sin(a));
  const y = b.y + motionScale * (p.x * Math.sin(a) + p.y * Math.cos(a));
  const s = (b.scale * p.size) / 100,
    angle = a + (p.angle * Math.PI) / 180,
    wall = wallLimits(b, angle, s);
  return {
    x: clamp(x, wall.left, wall.right),
    y: clamp(y, wall.top, wall.bottom),
    a: angle,
    s,
    alpha: p.opacity / 100,
  };
}
function brushPose(b) {
  const p = pose(b);
  const offset = (b.bodyOffsetY || 0) * p.s;
  p.x -= Math.sin(p.a) * offset;
  p.y += Math.cos(p.a) * offset;
  return p;
}
function paintTrail(b) {
  const p = brushPose(b),
    old = b.prev || p;
  const da = angleDiff(p.a, old.a);
  const count = Math.max(
    1,
    Math.ceil(
      (Math.hypot(p.x - old.x, p.y - old.y) +
        (Math.abs(da) * Math.max(b.w, b.h) * p.s) / 2) /
        1.25,
    ),
  );
  ink.fillStyle = b.color;
  for (let i = 1; i <= count; i++) {
    const f = i / count;
    ink.save();
    ink.translate(old.x + (p.x - old.x) * f, old.y + (p.y - old.y) * f);
    ink.rotate(old.a + da * f);
    const s = old.s + (p.s - old.s) * f;
    ink.scale(s, s);
    bodyPath(ink, b.shape, b.w, b.h);
    ink.fill();
    ink.restore();
  }
  if (oilSegments.length) {
    // Protect fresh oil only where this frame deposited ink.
    const radius = Math.hypot(b.w,b.h)*Math.max(old.s,p.s)/2 + 1;
    for (const segment of oilSegments) {
      if (segment.left <= Math.max(old.x,p.x)+radius && segment.right >= Math.min(old.x,p.x)-radius &&
          segment.top <= Math.max(old.y,p.y)+radius && segment.bottom >= Math.min(old.y,p.y)-radius) paintOil(segment);
    }
  }
  b.prev = p;
}
function act(b, action) {
  if (b.action === "dead") return;
  updateIdle(b, false, 0);
  b.carriedFlinch = (action === "soft" || action === "hard") &&
    state.hold?.b === b && state.hold.dragging;
  b.action = action;
  b.age = 0;
  if (action === "dead") b.frozenGait = b.gait;
}
function injure(b) {
  b.scarred = true;
  b.injury++;
  b.healAt = now + 5;
  act(b, ["default", "soft", "hard", "dead"][b.injury]);
  if (b.injury === 3) {
    if (state.selected === b) {
      state.selected = null;
      syncPicker();
    }
    $("desktop").classList.remove("carrying");
    state.hold = null;
    notify("Spider lost.", 1400);
  }
}
function updateHold(time) {
  const h = state.hold;
  if (!h) return;
  const elapsed = (time - h.start) / 1000;
  if (!h.dragging && !h.hits && elapsed * 1000 > h.selectMs && elapsed <= h.next &&
      Math.hypot(h.x - h.startX, h.y - h.startY) >= 4) {
    h.dragging = true;
    h.b.prev = null;
    act(h.b, "nudge");
    $("desktop").classList.add("carrying");
  }
  if (h.dragging) {
    const x = h.x + h.offsetX, y = h.y + h.offsetY;
    if (oilContact(h.b, x, y) === null) { h.b.x = x; h.b.y = y; }
  }
  while (state.hold && elapsed > h.next) {
    h.hits++;
    h.from = h.next;
    h.next += h.b.injury === 0 ? h.seriousGap : h.deathGap;
    injure(h.b);
  }
}
function releaseHold(time, cancel = false) {
  const h = state.hold;
  if (!h) return;
  if (!cancel) updateHold(time);
  if (!state.hold) return;
  if (h.dragging) {
    if (!h.b.carriedFlinch) {
      const drop = pose(h.b);
      h.b.x = drop.x;
      h.b.y = drop.y;
    }
    h.b.prev = null;
    if (h.b.action === "nudge") act(h.b, "default");
    contain(h.b);
    $("desktop").classList.remove("carrying");
  } else if (!cancel && !h.hits && time - h.start <= h.selectMs) {
    state.selected = h.b;
    syncPicker();
    notify("Spider selected.", 950);
  }
  state.hold = null;
}
function updateIdle(b, idle, dt) {
  if (!idle) {
    b.idleTime = null;
    b.bodyOffsetY = 0;
    return;
  }
  const settings = idleSprite.settings;
  const duration = settings.holds.idle;
  b.idleTime = ((b.idleTime ?? 0) + dt) % duration;
  const pose = sampleTrack(settings.actions.idle?.body, 1000 * b.idleTime / duration);
  // Subpixel steps let the silhouette cache span frames during the subtle bob.
  b.bodyOffsetY = Math.round(pose.y * 16) / 16;
}
function advance(b, dt) {
  b.age += dt;
  if (b.action === "dead") return;
  if (b.action !== "default" && b.age >= data.holds[b.action]) {
    act(b, "default");
  }
  if (state.hold?.dragging && state.hold.b === b) return;
  if (b.injury && now >= b.healAt && state.hold?.b !== b) {
    b.injury--;
    b.healAt = b.injury ? now + 5 : Infinity;
  }
  b.gait += dt;
  let nearest = null,
    soonest = Infinity, pursuitSpeed = 1;
  for (const f of state.food) {
    const d = Math.hypot(f.x - b.x, f.y - b.y);
    const speed = diets[b.preference].includes(f.letter) ? 1.35 : 0.75;
    const travel = d / speed;
    if (travel < soonest) {
      soonest = travel;
      pursuitSpeed = speed;
      nearest = f;
    }
  }
  const flat = nearestFlatFood(b.x,b.y,soonest);
  if(flat){nearest=flat;pursuitSpeed=1;}
  updateIdle(b, !nearest && b.action === "default", dt);
  let goal = b.dir;
  const wall = wallLimits(b, b.dir + Math.PI / 2, b.scale);
  const chasing = nearest && b.action !== "eat";
  if (chasing) {
    goal = Math.atan2(nearest.y - b.y, nearest.x - b.x);
    const reachableDistance = Math.hypot(
      clamp(nearest.x, wall.left, wall.right) - b.x,
      clamp(nearest.y, wall.top, wall.bottom) - b.y,
    );
    if (
      (nearest.flat ? Math.hypot(nearest.x-b.x, nearest.y-b.y) : reachableDistance) < Math.max(nearest.flat ? 1 : 12, b.w * b.scale * 0.48) &&
      b.action === "default"
    ) {
      if(nearest.flat){
        const radius=clamp(b.w*b.scale*.25,5,28);
        flatMark(nearest.x,nearest.y,nearest.x,nearest.y,radius,null);
      }else state.food.splice(state.food.indexOf(nearest), 1);
      let dx = 0, dy = 0;
      for (const other of state.bugs) {
        if (other === b || other.action === "dead") continue;
        const x = b.x - other.x, y = b.y - other.y;
        const squared = x*x + y*y;
        if (squared > 0 && squared < 160*160) { dx += x/squared; dy += y/squared; }
      }
      b.exitHeading = dx || dy ? Math.atan2(dy,dx) : b.dir + random(-1.4,1.4);
      act(b, "eat");
    }
  }
  if (b.action === "eat") goal = b.exitHeading;
  const reach = nearest ? 10 : Math.min(22, Math.min(W, H) * 0.04);
  let ax = Math.cos(goal),
    ay = Math.sin(goal);
  if (b.x < wall.left + reach)
    ax += 2.4 * clamp((wall.left + reach - b.x) / reach, 0, 1);
  if (b.x > wall.right - reach)
    ax -= 2.4 * clamp((b.x - wall.right + reach) / reach, 0, 1);
  if (b.y < wall.top + reach)
    ay += 2.4 * clamp((wall.top + reach - b.y) / reach, 0, 1);
  if (b.y > wall.bottom - reach)
    ay -= 2.4 * clamp((b.y - wall.bottom + reach) / reach, 0, 1);
  goal = Math.atan2(ay, ax);
  b.dir += clamp(angleDiff(goal, b.dir), -dt * 2.75, dt * 2.75);
  const distance =
    dt *
    b.speed *
    (chasing && b.action !== "eat" ? pursuitSpeed : nearest ? 1 : 0.05);
  const x = clamp(b.x + Math.cos(b.dir) * distance, wall.left, wall.right);
  const y = clamp(b.y + Math.sin(b.dir) * distance, wall.top, wall.bottom);
  const away = oilContact(b, x, y);
  if (away === null) { b.x = x; b.y = y; }
  else b.dir = away;
  contain(b);
  paintTrail(b);
}
function drawFood(c) {
  if(foodTiles.size || dirtyFoodTiles.size)c.drawImage(foodCanvas,0,0);
  if(metalUsed){flushChrome();c.drawImage(metalSurface,0,0);}
  if (markerUsed) {
    c.save();
    c.imageSmoothingEnabled = false;
    c.drawImage(markerLayer, 0, 0);
    c.restore();
  }
  c.fillStyle = "#0009FF";
  c.font = 'normal 21px "Times New Roman", Times, serif';
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (const f of state.food) {
    c.fillText(f.letter, f.x, f.y);
    const metrics = c.measureText(f.letter);
    c.fillRect(f.x - metrics.width / 2, f.y - metrics.alphabeticBaseline + 2, metrics.width, 1);
  }
}
function drawTrails(c, photo) {
  c.save();
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.clearRect(0, 0, W, H);
  c.drawImage(trail, 0, 0, W, H);
  for (const b of state.bugs) {
    if (photo && b.action === "dead") continue;
    const p = brushPose(b);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.a);
    c.globalCompositeOperation = "destination-out";
    c.globalAlpha = p.alpha;
    bodyPath(c, b.shape, b.w * p.s, b.h * p.s);
    c.lineWidth = 4;
    c.stroke();
    c.restore();
  }
  c.restore();
}
function drawScene(c, photo = false) {
  drawTrails(photo ? c : trailCtx, photo);
  c.save();
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!photo) c.clearRect(0, 0, W, H);
  drawFood(c);
  for (const b of state.bugs) {
    if (photo && b.action === "dead") continue;
    const p = pose(b);
    drawTile(c, b, p.x, p.y, p.a, p.s, p.alpha);
  }
  const h = state.hold;
  if (h && !photo) {
    const p = pose(h.b),
      elapsed = (performance.now() - h.start) / 1000,
      from = h.from;
    c.save();
    c.strokeStyle =
      h.b.injury >= 2 ? "#bd4036" : elapsed * 1000 > h.selectMs ? "#aa742c" : "#747474";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(
      p.x,
      p.y,
      (Math.max(h.b.w, h.b.h) * p.s) / 2 + 8,
      -Math.PI / 2,
      -Math.PI / 2 +
        Math.PI * 2 * clamp((elapsed - from) / (h.next - from), 0, 1),
    );
    c.stroke();
    c.restore();
  }
  c.restore();
}
const hitCanvas = document.createElement("canvas");
hitCanvas.width = hitCanvas.height = 5;
const hitCtx = hitCanvas.getContext("2d", { willReadFrequently: true });
function hitBug(x, y) {
  for (let i = state.bugs.length - 1; i >= 0; i--) {
    const b = state.bugs[i],
      p = pose(b);
    if (p.alpha < 0.015 || Math.hypot(x - p.x, y - p.y) > center * 1.42 * p.s)
      continue;
    hitCtx.clearRect(0, 0, 5, 5);
    drawTile(hitCtx, b, 2.5 + p.x - x, 2.5 + p.y - y, p.a, p.s);
    if (
      hitCtx.getImageData(0, 0, 5, 5).data.some((v, j) => j % 4 === 3 && v > 45)
    )
      return b;
  }
  return null;
}
let consumedPointer = null;
let foodStroke = null;
function dropLetter(x, y) {
  state.food.push({x, y, letter: String.fromCharCode(65 + Math.floor(Math.random() * 26))});
}
function paintFoodSection(stroke, x, y) {
  if (stroke.texture === "marker") paintMarker(stroke, x, y);
  else if (stroke.texture === "pixel") paintPixel(stroke, x, y);
  else if (stroke.texture === "pencil") paintPencil(stroke, x, y);
  else if (stroke.texture === "metal") paintMetal(stroke, x, y);
  else paintRibbon(stroke, x, y);
}
function extendFoodStroke(e) {
  const stroke = foodStroke;
  if (!stroke || stroke.id !== e.pointerId) return;
  const x = clamp(e.clientX, 0, W), y = clamp(e.clientY, 0, H);
  if (stroke.texture !== "alphabet") {
    if (x !== stroke.x || y !== stroke.y) paintFoodSection(stroke, x, y);
    stroke.x = x;
    stroke.y = y;
    return;
  }
  const dx = x - stroke.x, dy = y - stroke.y;
  const length = Math.hypot(dx, dy);
  let distance = stroke.remaining;
  while (distance <= length) {
    dropLetter(stroke.x + dx * distance / length, stroke.y + dy * distance / length);
    distance += stroke.step;
  }
  stroke.remaining = distance - length;
  stroke.x = x;
  stroke.y = y;
}
document.addEventListener(
  "pointerdown",
  (e) => {
    if (!state.ready || e.button !== 0 || !e.isPrimary) return;
    consumedPointer = null;
    const b = hitBug(e.clientX, e.clientY);
    const background = e.target === $("plate") || e.target === $("desktop");
    if (!b && !background) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    consumedPointer = e.pointerId;
    $("desktop").setPointerCapture(e.pointerId);
    if (b) {
      if (b.action === "dead") return;
      const p = pose(b),
        dx = p.x - e.clientX,
        dy = p.y - e.clientY;
      state.hold = {
        b,
        id: e.pointerId,
        start: performance.now(),
        startX: e.clientX, startY: e.clientY,
        x: e.clientX, y: e.clientY,
        offsetX: dx, offsetY: dy, dragging: false,
        hits: 0,
        from: 0,
        selectMs: tuning.nudge * 1000,
        seriousGap: tuning.serious - tuning.light,
        deathGap: tuning.death - tuning.serious,
        next: b.scarred ? injuredCutoff() : tuning.light,
      };
    } else if (state.oilMode) {
      applyOil(e, true);
    } else if (state.foodMode) {
      const step = $("letterStep").valueAsNumber;
      foodStroke = {...foodBrush, colors: foodBrush.colors.slice(), id: e.pointerId, x: e.clientX, y: e.clientY, step, remaining: step};
      if (foodStroke.texture === "alphabet") dropLetter(e.clientX, e.clientY);
      else paintFoodSection(foodStroke, e.clientX, e.clientY);
    } else spawn(e.clientX, e.clientY);
  },
  true,
);
function trackHold(e) {
  const h = state.hold;
  if (!h || e.pointerId !== h.id) return;
  h.x = e.clientX;
  h.y = e.clientY;
  updateHold(performance.now());
}
document.addEventListener("pointermove", e => {
  if (oilStroke) {
    for (const sample of e.getCoalescedEvents?.() || []) applyOil(sample);
    applyOil(e);
  } else if (foodStroke) {
    for (const sample of e.getCoalescedEvents?.() || []) extendFoodStroke(sample);
    extendFoodStroke(e);
  } else trackHold(e);
}, true);
document.addEventListener(
  "pointerup",
  (e) => {
    if (consumedPointer === e.pointerId) {
      e.stopImmediatePropagation();
      e.preventDefault();
      applyOil(e);
      oilStroke = null;
      extendFoodStroke(e);
      foodStroke = null;
      trackHold(e);
      releaseHold(performance.now());
    }
  },
  true,
);
document.addEventListener(
  "click",
  (e) => {
    if (consumedPointer !== null && e.detail > 0) {
      consumedPointer = null;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);
document.addEventListener("pointercancel", () => {
  oilStroke = null;
  foodStroke = null;
  releaseHold(performance.now(), true);
  consumedPointer = null;
});
window.addEventListener("blur", () => {
  oilStroke = null;
  foodStroke = null;
  releaseHold(performance.now(), true);
});
document.addEventListener("visibilitychange", () => {
  last = 0;
  oilStroke = null;
  foodStroke = null;
  releaseHold(performance.now(), true);
});
function resetPlate() {
  clearMetal();
  clearMarker();
  foodInk.clearRect(0,0,W,H);foodTiles.clear();dirtyFoodTiles.clear();
  oilSegments = [];
  state.oilMode = false;
  $("oilMode").setAttribute("aria-pressed","false");
  oilStroke = null;
  foodStroke = null;
  releaseHold(performance.now(), true);
  state.bugs.length = state.food.length = 0;
  state.selected = null;
  state.hold = null;
  state.foodMode = false;
  $("foodMode").setAttribute("aria-pressed", "false");
  ink.clearRect(0, 0, W, H);
  closeAllTools();
  resetDraft();
  drawScene(screenCtx);
  notify("Plate cleared. Tank kept.");
}
async function photograph() {
  const layer = document.createElement("canvas");
  layer.width = scene.width;
  layer.height = scene.height;
  drawScene(layer.getContext("2d"), true);
  const out = document.createElement("canvas");
  out.width = layer.width;
  out.height = layer.height;
  const c = out.getContext("2d");
  c.fillStyle = "#f1f1f1";
  c.fillRect(0, 0, out.width, out.height);
  c.drawImage(plateArt, 0, 0, out.width, out.height);
  c.drawImage(layer, 0, 0);
  const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png"));
  if (!blob) {
    notify("Could not save this photograph.");
    return;
  }
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download =
    "magic-plate-" + new Date().toISOString().replace(/[:.]/g, "-") + ".png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  notify("Photograph saved.");
}
function tick(ms) {
  const dt = last ? clamp((ms - last) / 1000, 0, 0.1) : 0;
  last = ms;
  now += dt;
  if (oilSegments.length) oilSegments = oilSegments.filter(s => s.expires > performance.now());
  updateHold(ms);
  for (const b of state.bugs) advance(b, dt);
  state.bugs = state.bugs.filter(
    (b) => b.action !== "dead" || b.age < data.holds.dead,
  );
  drawScene(screenCtx);
  drawPreviews(dt);
  requestAnimationFrame(tick);
}
