"use strict";
const $ = (id) => document.getElementById(id);
const scene = $("scene"),
  screenCtx = scene.getContext("2d"),
  trailLayer = $("trailLayer"),
  trailCtx = trailLayer.getContext("2d");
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
  W = w;
  H = h;
  DPR = d;
  for (const cv of [scene, trailLayer]) {
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
  }
  document.querySelectorAll(".window:not([hidden])").forEach(fitWindow);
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
  if (oilSegments.some(s => {
    const p = closestPoint(b.x,b.y,s.ax,s.ay,s.x,s.y);
    return Math.hypot(b.x-p.x,b.y-p.y) < s.r + Math.max(b.w,b.h)*b.scale/2;
  })) return null;
  state.bugs.push(b);
  paintTrail(b);
  return b;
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
    angle = a + (p.angle * Math.PI) / 180;
  return {
    x, y,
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
  const radius = Math.hypot(b.w,b.h)*Math.max(old.s,p.s)/2 + 1;
  visitTiles(trailPages,old.x,old.y,p.x,p.y,radius,createTrailTile,({ink})=>{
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
  });
  if (oilSegments.length) {
    // Protect fresh oil only where this frame deposited ink.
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
      Math.hypot(h.x - h.startX, h.y - h.startY) * camera.zoom >= 4) {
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
  if (b.idleTime !== null) return;
  let goal = b.dir;
  const offscreen = b.x < camera.x || b.x > camera.x+W/camera.zoom ||
    b.y < camera.y || b.y > camera.y+H/camera.zoom;
  if (offscreen && !nearest) return;
  const chasing = nearest && b.action !== "eat";
  if (chasing && !offscreen) {
    goal = Math.atan2(nearest.y - b.y, nearest.x - b.x);
    if (
      Math.hypot(nearest.x-b.x, nearest.y-b.y) < Math.max(nearest.flat ? 1 : 12, b.w * b.scale * 0.48) &&
      b.action === "default"
    ) {
      if(nearest.flat){
        const radius=clamp(b.w*b.scale*.25,5,28);
        eraseFood(nearest.x,nearest.y,nearest.x,nearest.y,radius);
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
  if (offscreen && nearest) {
    goal = Math.atan2(camera.y+H/(2*camera.zoom)-b.y,camera.x+W/(2*camera.zoom)-b.x);
  }
  b.dir += clamp(angleDiff(goal, b.dir), -dt * 2.75, dt * 2.75);
  const distance =
    dt *
    b.speed *
    (chasing && b.action !== "eat" ? pursuitSpeed : nearest ? 1 : 0.05);
  const x = b.x + Math.cos(b.dir) * distance;
  const y = b.y + Math.sin(b.dir) * distance;
  const away = oilContact(b, x, y);
  if (away === null) { b.x = x; b.y = y; }
  else b.dir = away;
  paintTrail(b);
}
function drawFood(c) {
  for (const tile of foodPages.values()) if (visibleTile(tile)) tile.draw(c);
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
  applyCamera(c);
  for (const tile of trailPages.values()) {
    if (visibleTile(tile)) drawWorldTile(c, tile.canvas, tile.x, tile.y);
  }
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
  applyCamera(c);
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
function extendFoodStroke(e) {
  const stroke = foodStroke;
  if (!stroke || stroke.id !== e.pointerId) return;
  const {x,y} = worldPoint(e);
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
    if (e.target !== $("plate") && e.target !== $("desktop")) return;
    const {x,y} = worldPoint(e);
    const b = hitBug(x,y);
    e.stopImmediatePropagation();
    e.preventDefault();
    consumedPointer = e.pointerId;
    $("desktop").setPointerCapture(e.pointerId);
    if (b) {
      if (b.action === "dead") return;
      const p = pose(b),
        dx = p.x - x,
        dy = p.y - y;
      state.hold = {
        b,
        id: e.pointerId,
        start: performance.now(),
        startX: x, startY: y,
        x, y,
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
      foodStroke = {...foodBrush, colors: foodBrush.colors.slice(), id: e.pointerId, x, y, step, remaining: step};
      if (foodStroke.texture === "alphabet") dropLetter(x, y);
      else paintFoodSection(foodStroke, x, y);
    } else spawn(x, y);
  },
  true,
);
function trackHold(e) {
  const h = state.hold;
  if (!h || e.pointerId !== h.id) return;
  Object.assign(h,worldPoint(e));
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
  foodPages.clear();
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
  trailPages.clear();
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
