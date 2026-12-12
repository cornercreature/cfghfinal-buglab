"use strict";
const windowNames = {
  lab: "Bug lab",
  food: "Food textures",
  tuning: "Tuning workbench",
  diet: "Spider diet",
  tank: "Bug tank",
  color: "Color picker",
  help: "Intern handbook",
  photo: "Download",
};
const icons = {
  tank: ["9e114", 75],
  color: ["2b49f", 72],
  reset: ["d1c12", 100],
  photo: ["64d25", 58],
  help: ["a7ade", 37],
};
const toolNames = {
  tuning: "Tuning workbench",
  diet: "Spider diet",
  lab: "Spider lab",
  tank: "Bug tank",
  color: "Color picker",
  reset: "Reset plate",
  photo: "Download",
  help: "Help",
};
const slotImages = ["80451", "6c34a", "8b38a", "cb4c9", "25399", "c8560"];
const windows = new Map();
let topWindow = 1,
  draft = null;
function labIcon() {
  const div = document.createElement("span");
  div.className = "bug-icon";
  const pieces = [
    ["3f091", 27.06, 0, 12.818, 12.818],
    ["c616d", 23.5, 18.52, 19.939, 19.939],
    ["8128f", 45.58, 9.97, 21.67, 37.03],
    ["02736", 0, 9.97, 21.67, 37.03, "scaleX(-1)"],
    ["55f38", 39.87, 20.65, 9.025, 8.062],
    ["f335d", 39.88, 20.65, 9.025, 8.062],
    ["4c23b", 39.88, 28.48, 9.025, 8.062, "scaleY(-1)"],
    ["cc199", 17.8, 20.65, 9.025, 8.062, "scaleX(-1)"],
    ["361b1", 17.8, 28.48, 9.025, 8.062, "rotate(180deg)"],
    ["c3c97", 27.4, 16.7, 11.394, 0.713, "rotate(90deg)"],
    ["adf97", 42.02, 28.48, 11.394, 0.713],
    ["adf97", 13.53, 28.48, 11.394, 0.713],
  ];
  for (const [file, x, y, w, h, t] of pieces) {
    const img = new Image();
    img.src = "assets/" + file + ".svg";
    img.alt = "";
    Object.assign(img.style, {
      left: (x / 67.25) * 100 + "%",
      top: (y / 47) * 100 + "%",
      width: (w / 67.25) * 100 + "%",
      height: (h / 47) * 100 + "%",
      transform: t || "none",
    });
    div.append(img);
  }
  return div;
}
function makeToolbar() {
  $("sequenceForm").onsubmit = event => {
    event.preventDefault();
    const input = $("alphabetSequence");
    alphabetSequence = input.value.replace(/[^a-zA-Z ]/g, "").toUpperCase();
    sequenceIndex = 0;
    input.value = alphabetSequence;
  };
  for (const [group, ids] of [
    ["topTools", ["lab", "tank", "color", "diet", "tuning"]],
    ["bottomTools", ["reset", "photo", "help"]],
  ]) {
    for (const id of ids) {
      const button = document.createElement("button");
      button.dataset.tool = id;
      button.dataset.tip = toolNames[id];
      button.setAttribute("aria-label", toolNames[id]);
      if (id === "lab") button.append(labIcon());
      else if (id === "diet") button.textContent = "Diet";
      else if (id === "tuning") {
        const icon = document.createElement("span");
        icon.className = "tuning-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
        button.append(icon);
      }
      else {
        const [file, w] = icons[id],
          img = new Image();
        img.src = "assets/" + file + ".svg";
        img.alt = "";
        img.style.width = w + "%";
        button.append(img);
      }
      if (windowNames[id]) button.setAttribute("aria-pressed", "false");
      button.onclick = () => {
        if (!state.ready) return;
        if (id === "reset") resetPlate();
        else if (id === "photo") {
          createWindow(id);
          setOpen(id, true);
          const win = windows.get(id);
          win.style.zIndex = ++topWindow;
          fitWindow(win);
          win.querySelector("input").focus();
        }
        else toggleWindow(id);
      };
      $(group).append(button);
      if (id !== "help") {
        const line = document.createElement("span");
        line.className = "rule";
        $(group).append(line);
      }
    }
  }
  for (const [id, unit] of [["oilSize","px"], ["oilTime","s"]]) {
    const input = $(id);
    input.oninput = () => { input.parentElement.querySelector("output").value = input.value + " " + unit; };
  }
  $("oilMode").onclick = () => {
    oilStroke = foodStroke = null;
    if (windows.has("food")) setOpen("food",false);
    state.foodMode = false;
    state.oilMode = !state.oilMode;
    $("foodMode").setAttribute("aria-pressed", false);
    $("oilMode").setAttribute("aria-pressed", state.oilMode);
    notify(state.oilMode ? "Essential oil · Drag to erase and repel spiders." : "Spider mode", 1500);
  };
  $("foodMode").onclick = () => {
    oilStroke = null;
    state.oilMode = false;
    $("oilMode").setAttribute("aria-pressed", false);
    foodStroke = null;
    state.foodMode = !state.foodMode;
    if (!windows.has("food")) createWindow("food");
    setOpen("food",state.foodMode);
    if(state.foodMode){windows.get("food").style.zIndex=++topWindow;fitWindow(windows.get("food"));}
    notify(
      state.foodMode
        ? "Food mode · Click or drag to place food."
        : "Spider mode · Click the plate to spawn.",
      1300,
    );
  };
}
function resetDraft() {
  draft = specimen("ellipse", 130, 210, "#65ff93");
  if (windows.has("lab")) refreshDraft(windows.get("lab"));
}
function setOpen(name, open) {
  windows.get(name).hidden = !open;
  if (name === "tuning" && !open) windows.get(name).querySelector("#trialHost").replaceChildren();
  if(name==="food"){
    state.foodMode=open;
    $("sequenceForm").hidden = !open || foodBrush.texture !== "alphabet";
    if(!open)foodStroke=null;
    $("foodMode").setAttribute("aria-pressed",String(open));
    return;
  }
  document
    .querySelector('[data-tool="' + name + '"]')
    .setAttribute("aria-pressed", String(open));
}
function closeAllTools() {
  for (const name of windows.keys()) setOpen(name, false);
}
function fitWindow(win) {
  if (win.parentElement.classList.contains("editor-dock")) return;
  const r = win.getBoundingClientRect();
  win.style.left = clamp(r.left, 0, Math.max(0, W - r.width)) + "px";
  win.style.top = clamp(r.top, 0, Math.max(0, H - r.height)) + "px";
}
function toggleWindow(name) {
  if (!windows.has(name)) createWindow(name);
  const win = windows.get(name);
  setOpen(name, win.hidden);
  if (!win.hidden) {
    win.style.zIndex = ++topWindow;
    fitWindow(win);
    if (name === "color") syncPicker();
    if (name === "diet") syncDiet();
    if (name === "tank") refreshTank();
  }
}
function createWindow(name) {
  if (windows.has(name)) return;
  const el = document.createElement("section");
  el.className = "window";
  el.dataset.name = name;
  el.hidden = true;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", windowNames[name]);
  const bar = document.createElement("div");
  bar.className = "titlebar";
  bar.innerHTML =
    '<div class="traffic"><button aria-label="Close window"></button><button aria-label="Minimize window"></button><button aria-label="Resize window"></button></div>';
  const title = document.createElement("span");
  title.textContent = windowNames[name];
  bar.append(title);
  const content = document.createElement("div");
  content.className = "window-content";
  content.append($(name + "Content").content.cloneNode(true));
  el.append(bar, content);
  $("windows").append(el);
  windows.set(name, el);
  const pos = {
    lab: [0.58, 0.025],
    tuning: [0.12, 0.04],
    color: [0.1, 0.37],
    diet: [0.12, 0.28],
    tank: [0.36, 0.19],
    help: [0.17, 0.12],
    photo: [0.7, 0.6],
    food: [0.72,0.32],
  }[name];
  el.style.left = W * pos[0] + "px";
  el.style.top = H * pos[1] + "px";
  el.addEventListener("pointerdown", () => {
    el.style.zIndex = ++topWindow;
  });
  let offset = null;
  bar.onpointerdown = (e) => {
    if (e.target.closest("button")) return;
    const r = el.getBoundingClientRect();
    offset = [e.clientX - r.left, e.clientY - r.top];
    bar.setPointerCapture(e.pointerId);
  };
  bar.onpointermove = (e) => {
    if (!offset) return;
    if (el.parentElement.classList.contains("editor-dock")) {
      $("windows").append(el);
      bar.setPointerCapture(e.pointerId);
    }
    el.style.left =
      clamp(e.clientX - offset[0], 0, Math.max(0, W - el.offsetWidth)) + "px";
    el.style.top =
      clamp(e.clientY - offset[1], 0, Math.max(0, H - el.offsetHeight)) + "px";
  };
  bar.onlostpointercapture = () => (offset = null);
  const [red, yellow, green] = bar.querySelectorAll("button");
  red.onclick = yellow.onclick = () => setOpen(name, false);
  green.onclick = () => {
    if (el.parentElement.classList.contains("editor-dock")) {
      const rect = el.getBoundingClientRect();
      $("windows").append(el);
      el.style.left = rect.left + "px";
      el.style.top = rect.top + "px";
    }
    el.classList.toggle("zoomed");
    fitWindow(el);
  };
  if (name === "food") setupFoodPanel(el);
  if (name === "tuning") setupWorkbench(el);
  if (name === "lab") setupLab(el);
  if (name === "color") setupPicker(el);
  if (name === "tank") refreshTank();
  if (name === "photo") el.querySelector("[data-download]").onclick =
    () => photograph(el.querySelector("input").checked);
}
function openEditingWindows() {
  for (const [side, names] of [
    ["left", ["lab", "tank", "tuning"]],
    ["right", ["food", "diet", "color", "photo"]],
  ]) {
    const dock = document.createElement("div");
    dock.className = "editor-dock " + side;
    $("windows").append(dock);
    for (const name of names) {
      createWindow(name);
      const win = windows.get(name);
      dock.append(win);
      if (name === "food") win.hidden = false;
      else setOpen(name, true);
    }
  }
  syncPicker();
  refreshTank();
}
function setupLab(el) {
  const apply = () => {
    draft ??= specimen("ellipse", 130, 210, "#65ff93");
    draft.w = +el.querySelector("[name=width]").value;
    draft.h = +el.querySelector("[name=length]").value;
    refreshDraft(el);
  };
  for (const b of el.querySelectorAll("[data-shape]"))
    b.onclick = () => {
      apply();
      draft.shape = b.dataset.shape;
      refreshDraft(el);
    };
  for (const range of el.querySelectorAll("input[type=range]")) range.oninput = apply;
  el.querySelector("[data-cmd=spawn]").onclick = () => {
    if(spawn(camera.x+W/(2*camera.zoom),camera.y+H/(2*camera.zoom),draft)) setOpen("lab",false);
  };
  el.querySelector("[data-cmd=clear]").onclick = () => {
    draft = null;
    refreshDraft(el);
  };
  el.querySelector("[data-cmd=add]").onclick = () => {
    if (!validDiet(draft?.diet)) return;
    if (
      state.tank.some(
        (v) => !v.starter && v.shape === draft.shape && v.w === draft.w && v.h === draft.h &&
          Boolean(v.randomColor) === Boolean(draft.randomColor) && (v.randomColor || v.color === draft.color) &&
          JSON.stringify(v.diet)===JSON.stringify(draft.diet),
      )
    ) {
      notify("That variety is already in the tank.");
      return;
    }
    if (state.tank.length >= 6) {
      notify("Tank full. Remove a variety to make room.");
      return;
    }
    state.tank.push({
      shape: draft.shape,
      w: draft.w,
      h: draft.h,
      color: draft.color,
      randomColor: Boolean(draft.randomColor),
      diet: structuredClone(draft.diet),
    });
    saveTank();
    refreshTank();
    notify("Variety added to the tank.");
  };
  refreshDraft(el);
}
function refreshDraft(el) {
  showVarietyColor(el, draft);
  el.querySelector("[data-cmd=add]").disabled = !validDiet(draft?.diet);
  el.querySelector("[data-cmd=spawn]").disabled = !validDiet(draft?.diet);
  showDietEditor(el.querySelector(".diet-editor"),draft?.diet,value=>{
    draft ??= specimen("ellipse",130,210,"#65ff93");
    draft.diet=value;refreshDraft(el);
  },true);
  for (const b of el.querySelectorAll("[data-shape]"))
    b.setAttribute("aria-pressed", String(b.dataset.shape === draft?.shape));
  if (draft) {
    el.querySelector("[name=length]").value = draft.h;
    el.querySelector("[name=width]").value = draft.w;
  }
}
function saveTank() {
  try {
    sessionStorage.setItem("buglab-tank-v1", JSON.stringify(state.tank.filter(v => !v.starter)));
  } catch {}
}
function restoreTank() {
  let previousDiet;
  try {
    previousDiet = JSON.parse(sessionStorage.getItem("buglab-starter-diet"));
    const list = JSON.parse(sessionStorage.getItem("buglab-tank-v1"));
    if (Array.isArray(list))
      state.tank = list
        .filter(
          (v) =>
            ["ellipse", "rectangle"].includes(v?.shape) &&
            v.w >= 45 &&
            v.w <= 260 &&
            v.h >= 55 &&
            v.h <= 260 &&
            /^#[0-9a-f]{6}$/i.test(v.color),
        )
        .slice(0, 6);
    for (const variety of state.tank) {
      variety.randomColor ??= true; // Older tank entries randomized every birth.
      if (!validDiet(variety.diet)) {
        const legacy = variety.preference === "A–J" ? "A-J" : variety.preference;
        variety.diet = validRule(legacy) ? [legacy] : null;
      }
    }
  } catch {}
  const previous = Array.isArray(previousDiet) && validDiet(previousDiet) ? previousDiet : [];
  let diet;
  if (pageMode === "preview" && previous.length === 3 && previous.every(rule => Object.hasOwn(paintNames,rule))) {
    diet = previous;
  } else {
    diet = starterDiet(previous);
    try {
      sessionStorage.setItem("buglab-starter-diet", JSON.stringify(diet));
    } catch {}
  }
  let color = randomColor();
  try {
    const saved = sessionStorage.getItem("buglab-starter-color");
    if (pageMode === "preview" && /^#[0-9a-f]{6}$/i.test(saved)) color = saved;
    else sessionStorage.setItem("buglab-starter-color", color);
  } catch {}
  state.tank.unshift({starter: true, shape: "ellipse", w: 130, h: 210, color, diet});
}
function showVarietyColor(el, variety, changed = () => {}) {
  const host = el.querySelector(".variety-color");
  host.replaceChildren();
  if (!variety) return;
  host.append($("varietyColorControls").content.cloneNode(true));
  const [picker, hex, random] = host.querySelectorAll("input");
  function sync() {
    picker.value = variety.color;
    hex.value = variety.color.toUpperCase();
    random.checked = Boolean(variety.randomColor);
    picker.disabled = hex.disabled = random.checked;
  }
  picker.oninput = () => {
    variety.color = picker.value;
    sync();
    changed();
  };
  hex.oninput = () => {
    const match = /^#?([0-9a-f]{6})$/i.exec(hex.value);
    if (!match) return;
    variety.color = picker.value = "#" + match[1].toLowerCase();
    changed();
  };
  hex.onblur = sync;
  random.onchange = () => {
    variety.randomColor = random.checked;
    sync();
    changed();
  };
  sync();
}
function preview(cv, b, angle = 0.3) {
  const w = cv.clientWidth,
    h = cv.clientHeight;
  if (!w || !h) return;
  if (cv.width !== Math.round(w * DPR) || cv.height !== Math.round(h * DPR)) {
    cv.width = Math.round(w * DPR);
    cv.height = Math.round(h * DPR);
  }
  const c = cv.getContext("2d");
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.clearRect(0, 0, w, h);
  if (b)
    drawTile(
      c,
      b,
      w / 2,
      h * 0.51,
      angle,
      Math.min(
        w / (345 + Math.max(0, b.w - 160)),
        h / (330 + Math.max(0, b.h - 160)),
      ),
      1,
    );
}
function refreshTank() {
  const el = windows.get("tank");
  if (!el) return;
  const grid = el.querySelector(".tank-grid");
  grid.replaceChildren();
  showVarietyColor(el, null);
  // Keep all saved varieties accessible when a full tank gains its starter.
  const slots = Math.max(6, state.tank.length);
  for (let i = 0; i < slots; i++) {
    const slot = document.createElement("div");
    slot.className = "slot";
    slot.style.background =
      "url(assets/" + slotImages[i % slotImages.length] + ".svg) center / 100% 100%";
    if (state.tank[i]) {
      const v = state.tank[i],
        cv = document.createElement("canvas");
      cv.className = "specimen";
      cv.setAttribute("aria-label", v.starter ? "Starter spider" : v.shape + " variety");
      slot.append(cv);
      const label = document.createElement("span");
      label.className = "diet-label";
      label.textContent = v.diet==="random" ? "Random at birth" : v.diet?.map(labelRule).join(" › ") || "Choose diet in lab";
      if (v.starter) label.textContent = "Starter · " + label.textContent;
      label.title = label.textContent;
      slot.append(label);
      const rem = document.createElement("button");
      rem.className = "remove";
      rem.textContent = "×";
      rem.setAttribute("aria-label", "Remove variety " + (i + 1));
      rem.onclick = () => {
        state.tank.splice(i, 1);
        saveTank();
        refreshTank();
      };
      slot.append(rem);
      const b = specimen(v.shape, v.w, v.h, v.color);
      if (!v.starter) {
        const edit = document.createElement("button");
        edit.className = "edit-variety-color";
        edit.textContent = "Color";
        edit.setAttribute("aria-label", "Edit color of variety " + (i+1));
        edit.onclick = () => {
          showVarietyColor(el, v, () => {
            saveTank();
            b.color = v.color;
            preview(cv, b);
          });
          el.querySelector(".variety-color legend").textContent = "Variety " + (i+1) + " color at birth";
          el.querySelector(".variety-color").scrollIntoView({block:"nearest"});
        };
        slot.append(edit);
      }
      requestAnimationFrame(() => preview(cv, b));
    }
    grid.append(slot);
  }
  el.querySelector(".tank-count").textContent =
    state.tank.length + " / " + slots + " varieties";
}
function setupPicker(el) {
  const box = el.querySelector(".rgb");
  for (const [i, ch] of ["R", "G", "B"].entries()) {
    const label = document.createElement("label"),
      r = document.createElement("input");
    r.type = "range";
    r.min = 0;
    r.max = 255;
    r.dataset.channel = i;
    r.setAttribute("aria-label", { R: "Red", G: "Green", B: "Blue" }[ch]);
    label.append(ch, r);
    box.append(label);
    r.oninput = () => {
      const b = state.selected;
      if (!b || b.action === "dead") return;
      b.color =
        "#" +
        Array.from(box.querySelectorAll("input"), (i) =>
          (+i.value).toString(16).padStart(2, "0"),
        ).join("");
      b.prev = brushPose(b);
    };
  }
  syncPicker();
}
function syncPicker() {
  syncDiet();
  const el = windows.get("color");
  if (!el) return;
  const b = state.selected;
  el.querySelector(".empty-target").hidden = Boolean(b);
  for (const r of el.querySelectorAll("input")) {
    r.disabled = !b;
    r.value = b
      ? parseInt(
          b.color.slice(1 + 2 * r.dataset.channel, 3 + 2 * r.dataset.channel),
          16,
        )
      : 0;
  }
}
function syncDiet() {
  const host=windows.get("diet")?.querySelector(".diet-editor");
  if(!host) return;
  const b=state.selected;
  showDietEditor(host,b?.diet,b && (value=>{ b.diet=value; syncDiet(); }),false);
}
function drawPreviews(dt) {
  const lab = windows.get("lab");
  if (lab && !lab.hidden) {
    if (draft) draft.gait += dt;
    preview(lab.querySelector("canvas"), draft);
  }
  const color = windows.get("color");
  if (color && !color.hidden)
    preview(color.querySelector("canvas"), state.selected, 0);
}
document.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "f" && state.ready && !e.repeat &&
      !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing &&
      !e.target.isContentEditable && !e.target.closest?.("textarea, select, input:not([type=range])")) {
    e.preventDefault();
    $("foodMode").click();
    return;
  }
  if (e.key === "Escape") {
    const open = [...windows.entries()]
      .filter(([, w]) => !w.hidden)
      .sort((a, b) => +b[1].style.zIndex - +a[1].style.zIndex);
    if (open.length) setOpen(open[0][0], false);
  }
});
async function init() {
  setupCamera();
  makeToolbar();
  resizeGame();
  restoreTank();
  window.addEventListener("resize", resizeGame);
  try {
    await loadSprite();
    resetDraft();
    state.ready = true;
    if (pageMode === "tuning") toggleWindow("tuning");
    if (pageMode === "preview" && validDiet(state.tank[0]?.diet)) spawn(W/2,H/2);
    else if(pageMode !== "tuning" && pageMode !== "preview") openEditingWindows();
    notify("Choose a diet in the Spider Lab to spawn a spider.", 3400);
    requestAnimationFrame(tick);
  } catch (error) {
    notify(
      "The spider artwork could not load. Reload the plate to try again.",
      0,
    );
    console.error(error);
  }
}
if (pageMode === "preview") document.body.classList.add("trial");
init();
