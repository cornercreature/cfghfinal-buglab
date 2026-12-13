"use strict";
function starterName(variety, number) {
  return variety.name?.trim() || "Starter " + number;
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
function showVarietyColor(el, variety, changed = () => {}) {
  const host = el.querySelector(".variety-color");
  host.replaceChildren();
  if (!variety) return;
  host.innerHTML = `<fieldset class="birth-diet"><legend>Color at birth</legend>
        <input type="color" aria-label="Default color">
        <input type="text" aria-label="Hex color" maxlength="7" size="7" spellcheck="false">
        <label><input type="checkbox"> Random at birth</label>
      </fieldset>`;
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
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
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
