"use strict";
const $ = (id) => document.getElementById(id);
const scene = $("scene"),
  screenCtx = scene.getContext("2d"),
  trailLayer = $("trailLayer"),
  trailCtx = trailLayer.getContext("2d");
const state = {
  bugs: [],
  showSpiders: true,
  food: [],
  tank: [],
  selectedVariety: null,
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
function spawn(x, y, v = state.selectedVariety) {
  if (!v) {
    notify(state.tank.length ? "Select a Bug Tank card to spawn that variety." : "Add a variety to the Bug Tank from the Lab first.");
    return null;
  }
  if (!validDiet(v?.diet)) {
    if (!windows.has("lab") || windows.get("lab").hidden) toggleWindow("lab");
    notify("Choose a diet or Random in the Spider Lab first.");
    return null;
  }
  const b = Object.assign(
    specimen(v.shape, v.w, v.h, v.randomColor ? randomColor() : v.color),
    {
      id: nextId++,
      name: v.name?.trim() || "",
      diet: v.diet === "random" ? randomDiet() : v.diet.slice(),
      exitHeading: 0,
      x,
      y,
      dir: random(-Math.PI, Math.PI),
      scale: random(0.15, 0.8) / camera.zoom,
      speed: random(24, 46),
      wanderAngle: 0,
      wanderTime: 0,
      wanderGoal: 0,
      phase: random(0, 12),
      gait: random(0, 0.3),
      injury: 0,
      scarred: false,
      healAt: Infinity,
      prev: null,
    },
  );
  if (!dietTarget(b)) updateIdle(b, true, 0);
  if (oilSegments.some(s => {
    const p = closestPoint(b.x,b.y,s.ax,s.ay,s.x,s.y);
    return Math.hypot(b.x-p.x,b.y-p.y) < s.r + Math.max(b.w,b.h)*b.scale/2;
  })) return null;
  state.bugs.push(b);
  tutorialAction("spawn", b);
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
  const distance = Math.hypot(p.x-old.x,p.y-old.y)/count;
  for (let i=1; i<=count; i++) {
    const f=i/count;
    stampTrail(b, old.x+(p.x-old.x)*f, old.y+(p.y-old.y)*f,
      old.a+da*f, old.s+(p.s-old.s)*f, distance);
  }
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
    tutorialAction("select", h.b);
  }
  if (h.dragging && !cancel) tutorialAction("drop", h.b);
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
  const food = dietTarget(b);
  updateIdle(b, !food && b.action === "default", dt);
  if (!food) return;
  let goal = b.exitHeading;
  let distance = dt * b.speed * 0.05;
  if (b.action !== "eat") {
    const target = food.flat ? food : letterBitePoint(b,food);
    const dx = target.x-b.x, dy = target.y-b.y;
    const remaining = Math.hypot(dx,dy);
    const reach = Math.max(food.flat ? 1 : 12, b.w * b.scale * 0.48);
    if (remaining <= reach && b.action === "default") {
      if (food.flat) {
        const radius=clamp(b.w*b.scale*.25,5,28);
        biteFood(food,radius);
        b.paintBite = null;
      } else {
        state.food.splice(state.food.indexOf(food), 1);
        b.letterBite = null;
      }
      let dx = 0, dy = 0;
      for (const other of state.bugs) {
        if (other === b || other.action === "dead") continue;
        const x = b.x - other.x, y = b.y - other.y;
        const squared = x*x + y*y;
        if (squared > 0 && squared < 160*160) { dx += x/squared; dy += y/squared; }
      }
      b.exitHeading = dx || dy ? Math.atan2(dy,dx) : b.dir + random(-1.4,1.4);
      act(b, "eat");
      return;
    }
    // Hold a steering bias for part of a stride, then ease toward the next one.
    b.wanderTime -= dt;
    if (b.wanderTime <= 0) {
      b.wanderTime = random(0.55,1.35);
      b.wanderGoal = random(-0.48,0.48);
    }
    b.wanderAngle += (b.wanderGoal-b.wanderAngle) * (1-Math.exp(-3*dt));
    const bearing = Math.atan2(dy,dx);
    goal = bearing + b.wanderAngle * clamp((remaining-reach)/b.speed,0,1);
    // Shorten the forward step during sharp turns so a small target can't be orbited.
    distance = Math.min(dt*b.speed,remaining) * Math.max(0,Math.cos(angleDiff(bearing,b.dir)));
  }
  b.dir += clamp(angleDiff(goal, b.dir), -dt * 2.75, dt * 2.75);
  const x = b.x + Math.cos(b.dir) * distance;
  const y = b.y + Math.sin(b.dir) * distance;
  const away = oilContact(b, x, y);
  if (away === null) { b.x = x; b.y = y; }
  else b.dir = away;
  paintTrail(b);
}
function drawLetter(c,letter,x,y,size) {
  c.fillStyle = "#0009FF";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `normal ${size}px "Times New Roman", Times, serif`;
  c.fillText(letter,x,y);
  const metrics = c.measureText(letter);
  c.fillRect(x-metrics.width/2,y-metrics.alphabeticBaseline+2*size/21,metrics.width,size/21);
}
const letterPixels = new Map();
function letterBitePoint(b,food) {
  if (b.letterBite?.food === food) return b.letterBite;
  let pixels = letterPixels.get(food.letter);
  if (!pixels) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d");
    drawLetter(ctx,food.letter,32,32,48);
    const rgba = ctx.getImageData(0,0,64,64).data;
    pixels = [];
    for (let i=0;i<64*64;i++) if (rgba[i*4+3]>=128) pixels.push(i);
    letterPixels.set(food.letter,pixels);
  }
  const index = pixels[Math.floor(Math.random()*pixels.length)];
  const scale = (food.fontSize ?? 21)/48;
  b.letterBite = {food,x:food.x+(index%64-31.5)*scale,
    y:food.y+(Math.floor(index/64)-31.5)*scale};
  return b.letterBite;
}
function drawFood(c) {
  for (const tile of foodPages.values()) if (visibleTile(tile)) tile.draw(c);
  for (const f of state.food) drawLetter(c,f.letter,f.x,f.y,f.fontSize ?? 21);
}
function drawTrails(c, spiders) {
  c.save();
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.clearRect(0, 0, W, H);
  applyCamera(c);
  for (const tile of trailPages.values()) {
    if (visibleTile(tile)) drawWorldTile(c, tile.canvas, tile.x, tile.y);
  }
  for (const b of spiders) {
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
function drawScene(c, photo = false, spiders = state.showSpiders ? state.bugs : []) {
  drawTrails(photo ? c : trailCtx, spiders);
  c.save();
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!photo) c.clearRect(0, 0, W, H);
  applyCamera(c);
  drawFood(c);
  for (const b of spiders) {
    const p = pose(b);
    drawTile(c, b, p.x, p.y, p.a, p.s, p.alpha);
  }
  const h = state.hold;
  if (h && !photo && state.showSpiders) {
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
  if (!state.showSpiders) return null;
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
let alphabetSequence = "";
let sequenceIndex = 0;
function dropLetter(x, y) {
  let letter;
  if (alphabetSequence) {
    letter = alphabetSequence[sequenceIndex];
    sequenceIndex = (sequenceIndex + 1) % alphabetSequence.length;
    if (letter === " ") return;
  } else {
    letter = alphabetFood[Math.floor(Math.random() * alphabetFood.length)];
  }
  state.food.push({x, y, fontSize: 21 / camera.zoom, letter});
  tutorialAction("food");
}
function extendFoodStroke(e) {
  const stroke = foodStroke;
  if (!stroke || stroke.id !== e.pointerId) return;
  const dxScreen=e.clientX-stroke.clientX, dyScreen=e.clientY-stroke.clientY;
  if (!dxScreen && !dyScreen) return;
  Object.assign(stroke, worldPoint(stroke));
  stroke.clientX=e.clientX;
  stroke.clientY=e.clientY;
  const {x,y} = worldPoint(e);
  if (stroke.texture !== "alphabet") {
    if (x !== stroke.x || y !== stroke.y) paintFoodSection(stroke, x, y);
    stroke.x = x;
    stroke.y = y;
    return;
  }
  const dx = x - stroke.x, dy = y - stroke.y;
  // Keep spacing progress in screen pixels across zoom changes.
  const length = Math.hypot(dxScreen, dyScreen);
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
      foodStroke = {...foodBrush, colors: foodBrush.colors.slice(), id: e.pointerId, x, y,
        clientX:e.clientX, clientY:e.clientY, step, remaining: step};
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
  tutorialAction("reset");
}
async function photograph(showSpiders) {
  const layer = document.createElement("canvas");
  layer.width = scene.width;
  layer.height = scene.height;
  drawScene(layer.getContext("2d"), true, showSpiders ? state.bugs : []);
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
  tutorialAction("photo");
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
  positionTutorial(ms);
  requestAnimationFrame(tick);
}
