"use strict";
const windowNames = {
  lab: "Bug lab",
  food: "Food",
  tuning: "Tuning workbench",
  diet: "Spider diet",
  tank: "Bug tank",
  color: "Color picker",
  help: "Intern handbook",
  photo: "Download",
};
const icons = {
  tank: ["9e114.svg", 75],
  color: ["2b49f.svg", 72],
  diet: ["diet-icon.png?v=2", 100],
  reset: ["d1c12.svg", 100],
  photo: ["64d25.svg", 58],
  help: ["a7ade.svg", 37],
};
const toolNames = {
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
    alphabetSequence = input.value.replace(/[^a-zA-Z0-9 ]/g, "").toUpperCase();
    sequenceIndex = 0;
    input.value = alphabetSequence;
  };
  for (const [group, ids] of [
    ["topTools", ["lab", "tank", "color", "diet"]],
    ["bottomTools", ["reset", "photo", "help"]],
  ]) {
    for (const id of ids) {
      const button = document.createElement("button");
      button.dataset.tool = id;
      button.dataset.tip = toolNames[id];
      button.setAttribute("aria-label", toolNames[id]);
      if (id === "lab") button.append(labIcon());
      else {
        const [file, w] = icons[id],
          img = new Image();
        img.src = "assets/" + file;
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
    ?.setAttribute("aria-pressed", String(open));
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
function enableWindowDrag(el, bar) {
  const host = $("windows");
  bar.onpointerdown = (down) => {
    if (!down.isPrimary || down.button !== 0 || down.target.closest("button")) return;
    const rect = el.getBoundingClientRect();
    const offsetX = down.clientX - rect.left, offsetY = down.clientY - rect.top;
    const docks = Array.from(host.querySelectorAll(".editor-dock"));
    const listeners = new AbortController();
    let dragging = false, destination = null;

    function dockAt(x) {
      return docks.find(dock => {
        const bounds = dock.getBoundingClientRect();
        return dock.classList.contains("left") ? x <= bounds.right : x >= bounds.left;
      });
    }
    function move(e) {
      if (e.pointerId !== down.pointerId) return;
      if (!dragging) {
        if (Math.hypot(e.clientX-down.clientX, e.clientY-down.clientY) < 4) return;
        dragging = true;
        if (el.parentElement !== host) host.append(el);
      }
      el.style.left = clamp(e.clientX-offsetX, 0, Math.max(0, W-el.offsetWidth)) + "px";
      el.style.top = clamp(e.clientY-offsetY, 0, Math.max(0, H-el.offsetHeight)) + "px";
      const dock = dockAt(e.clientX);
      if (dock !== destination) {
        destination?.classList.remove("drop-target");
        destination = dock;
        destination?.classList.add("drop-target");
      }
    }
    function finish(e) {
      if (e.pointerId !== down.pointerId) return;
      destination?.classList.remove("drop-target");
      listeners.abort();
      if (e.type === "pointerup" && dragging) {
        const dock = dockAt(e.clientX);
        if (dock) {
          const next = Array.from(dock.children).find(other => {
            if (other.hidden) return false;
            const r = other.getBoundingClientRect();
            return e.clientY < r.top + r.height/2;
          });
          el.classList.remove("zoomed");
          el.style.removeProperty("left");
          el.style.removeProperty("top");
          dock.insertBefore(el, next ?? null);
        }
      }
      if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
    }
    // Capture on the stationary host so reparenting a window cannot interrupt the drag.
    host.setPointerCapture(down.pointerId);
    host.addEventListener("pointermove", move, {signal:listeners.signal});
    for (const event of ["pointerup","pointercancel","lostpointercapture"])
      host.addEventListener(event, finish, {signal:listeners.signal});
  };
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
  enableWindowDrag(el, bar);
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
  if (name === "help") el.querySelector("[data-follow-tutorial]").onclick = startTutorial;
  if (name === "photo") el.querySelector("[data-download]").onclick =
    () => photograph(el.querySelector("input").checked);
}
function setupEditingDocks() {
  for (const [side, names] of [
    ["left", ["lab", "tank"]],
    ["right", ["food", "diet", "color", "photo"]],
  ]) {
    const dock = document.createElement("div");
    dock.className = "editor-dock " + side;
    $("windows").append(dock);
    for (const name of names) {
      createWindow(name);
      const win = windows.get(name);
      dock.append(win);
    }
  }
  syncPicker();
  refreshTank();
}
function setupLab(el) {
  const nameInput = el.querySelector("[name=bugName]");
  nameInput.oninput = () => {
    if (!draft) {
      draft = specimen("ellipse", 130, 210, "#65ff93");
      draft.name = nameInput.value;
      refreshDraft(el);
    } else draft.name = nameInput.value;
  };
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
    const name = draft.name?.trim() || "";
    if (
      state.tank.some(
        (v) => !v.starter && (v.name || "") === name && v.shape === draft.shape && v.w === draft.w && v.h === draft.h &&
          Boolean(v.randomColor) === Boolean(draft.randomColor) && (v.randomColor || v.color === draft.color) &&
          JSON.stringify(v.diet)===JSON.stringify(draft.diet),
      )
    ) {
      notify("That variety is already in the tank.");
      return;
    }
    if (state.tank.filter(v => !v.starter).length >= 6) {
      notify("Tank full. Remove a variety to make room.");
      return;
    }
    state.tank.push({
      name,
      shape: draft.shape,
      w: draft.w,
      h: draft.h,
      color: draft.color,
      randomColor: Boolean(draft.randomColor),
      diet: structuredClone(draft.diet),
    });
    saveTank();
    refreshTank();
    const nextDimension = (input, previous) => {
      const min = Number(input.min);
      const value = min + Math.floor(Math.random() * (Number(input.max) - min));
      return value >= previous ? value + 1 : value;
    };
    draft.name = "";
    draft.h = nextDimension(el.querySelector("[name=length]"), draft.h);
    draft.w = nextDimension(el.querySelector("[name=width]"), draft.w);
    draft.color = randomColor();
    refreshDraft(el);
    notify("Variety added to the tank.");
  };
  refreshDraft(el);
}
function refreshDraft(el) {
  el.querySelector("[name=bugName]").value = draft?.name ?? "";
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
  try {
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
  state.tank.unshift(...starterBugs.map(v => ({...structuredClone(v), starter: true})));
}
const tankSpecimens = new WeakMap();
const tankCardObserver = new ResizeObserver(entries => {
  for (const {target} of entries) preview(target, tankSpecimens.get(target));
});
function refreshTank() {
  const el = windows.get("tank");
  if (!el) return;
  const starters = el.querySelector(".starter-grid");
  const customs = el.querySelector(".custom-grid");
  tankCardObserver.disconnect();
  starters.replaceChildren();
  customs.replaceChildren();
  showVarietyColor(el, null);
  const slots = starterBugs.length + 6;
  for (let i = 0; i < slots; i++) {
    const isStarter = i < starterBugs.length;
    const grid = isStarter ? starters : customs;
    const number = isStarter ? i + 1 : i - starterBugs.length + 1;
    const slot = document.createElement("div");
    slot.className = "slot";
    slot.style.background =
      "url(assets/" + slotImages[i % slotImages.length] + ".svg) center / 100% 100%";
    if (state.tank[i]) {
      const v = state.tank[i],
        cv = document.createElement("canvas");
      cv.className = "specimen";
      const cardName = v.starter ? starterName(v, number) : v.name;
      cv.setAttribute("aria-label", cardName || v.shape + " variety");
      const pick = document.createElement("button");
      pick.type = "button";
      pick.className = "tank-pick";
      pick.setAttribute("aria-label", "Select " + (v.name?.trim() || (v.starter ? "starter " : "variety ") + number));
      pick.setAttribute("aria-pressed", String(v === state.selectedVariety));
      pick.onclick = () => {
        state.selectedVariety = v;
        for (const card of el.querySelectorAll(".tank-pick"))
          card.setAttribute("aria-pressed", String(card === pick));
        if (state.foodMode) $("foodMode").click();
        if (state.oilMode) $("oilMode").click();
        if ($("panTool").ariaPressed === "true") $("panTool").click();
        notify("Click the canvas to spawn this variety.");
      };
      slot.append(pick);
      pick.append(cv);
      if (cardName) {
        const label = document.createElement("span");
        label.className = "tank-card-name";
        label.textContent = cardName;
        label.title = label.textContent;
        pick.append(label);
      }
      const b = specimen(v.shape, v.w, v.h, v.color);
      if (!v.starter) {
        const rem = document.createElement("button");
        rem.className = "remove";
        rem.textContent = "×";
        rem.setAttribute("aria-label", "Remove variety " + number);
        rem.onclick = () => {
          state.tank.splice(i, 1);
          if (state.selectedVariety === v) state.selectedVariety = state.tank[0] ?? null;
          saveTank();
          refreshTank();
        };
        slot.append(rem);
        const edit = document.createElement("button");
        edit.className = "edit-variety-color";
        edit.textContent = "Color";
        edit.setAttribute("aria-label", "Edit color of variety " + number);
        edit.onclick = () => {
          showVarietyColor(el, v, () => {
            saveTank();
            b.color = v.color;
            preview(cv, b);
          });
          el.querySelector(".variety-color legend").textContent = "Variety " + number + " color at birth";
          el.querySelector(".variety-color").scrollIntoView({block:"nearest"});
        };
        slot.append(edit);
      }
      tankSpecimens.set(cv, b);
      tankCardObserver.observe(cv);
    }
    grid.append(slot);
  }
  el.querySelector(".tank-count").textContent =
    (state.tank.length - starterBugs.length) + " / 6 custom varieties";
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
    if (pageMode === "preview" && validDiet(state.tank[0]?.diet)) {
      state.selectedVariety = state.tank[0];
      spawn(W/2,H/2);
    }
    if (pageMode === "plate") {
      setupEditingDocks();
      if (!tutorialSeen()) startTutorial();
      else notify("Select a Bug Tank card, then click the canvas to spawn.", 3400);
    }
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
