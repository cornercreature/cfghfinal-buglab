"use strict";
const library = structuredClone(starterBugs);
let slotIndex = 0;
const editor = document.querySelector(".lab-inner");
const cards = document.querySelector(".starter-cards");
const statusText = document.querySelector("#status");
const exportButton = document.querySelector("#export-set");
const fileInput = document.querySelector("#set-file");
const nameInput = document.querySelector("#starter-name");

function validStarter(v) {
  return ["ellipse", "rectangle"].includes(v?.shape) &&
    (v.name === undefined || typeof v.name === "string") &&
    Number.isInteger(v.w) && v.w >= 45 && v.w <= 260 &&
    Number.isInteger(v.h) && v.h >= 55 && v.h <= 260 &&
    /^#[0-9a-f]{6}$/i.test(v.color) && typeof v.randomColor === "boolean" && validDiet(v.diet);
}
function updateExport() {
  const invalid = library.findIndex(v => !validStarter(v));
  exportButton.disabled = invalid !== -1;
  statusText.textContent = invalid === -1 ? "" : "Choose a diet for " + starterName(library[invalid], invalid + 1) + " before exporting.";
}
function showSlot(index) {
  slotIndex = index;
  const v = library[index];
  nameInput.placeholder = "Starter " + (index + 1);
  nameInput.value = v.name ?? "";
  document.querySelector("#slot-title").textContent = starterName(v, index + 1);
  [...cards.children].forEach((card, i) => {
    card.querySelector("span").textContent = starterName(library[i], i + 1);
    card.setAttribute("aria-pressed", String(i === index));
  });
  for (const btn of editor.querySelectorAll("[data-shape]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.shape === v.shape));
    btn.onclick = () => { v.shape = btn.dataset.shape; showSlot(index); };
  }
  for (const input of editor.querySelectorAll(".dimension input")) {
    input.value = v[input.name];
    input.oninput = () => { v[input.name] = input.valueAsNumber; };
  }
  showVarietyColor(editor, v);
  showDietEditor(editor.querySelector(".diet-editor"), v.diet, diet => {
    v.diet = diet;
    showSlot(index);
  }, true);
  updateExport();
}
library.forEach((_, i) => {
  const card = document.createElement("button");
  card.append(document.createElement("canvas"), document.createElement("span"));
  card.onclick = () => showSlot(i);
  cards.append(card);
});
nameInput.oninput = () => {
  const v = library[slotIndex];
  v.name = nameInput.value.trim();
  const label = starterName(v, slotIndex + 1);
  cards.children[slotIndex].querySelector("span").textContent = label;
  document.querySelector("#slot-title").textContent = label;
  updateExport();
};
exportButton.onclick = () => {
  if (!library.every(validStarter)) return;
  const content = "const starterBugs = " + JSON.stringify(library, null, 2) + ";\n";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], {type: "text/javascript"}));
  link.download = "starter-bugs.js";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
document.querySelector("#open-set").onclick = () => fileInput.click();
fileInput.onchange = async () => {
  const file = fileInput.files[0];
  if (!file) return;
  try {
    const match = /^\s*const starterBugs\s*=\s*([\s\S]+?);?\s*$/.exec(await file.text());
    const set = JSON.parse(match?.[1] ?? "");
    if (!Array.isArray(set) || set.length !== 6 || !set.every(validStarter)) throw new Error();
    library.splice(0, 6, ...set);
    showSlot(0);
  } catch {
    statusText.textContent = "Choose an exported set containing six valid starter bugs.";
  }
  fileInput.value = "";
};
showSlot(0);
loadSprite().then(() => {
  const actors = library.map(() => specimen());
  const canvases = cards.querySelectorAll("canvas");
  const live = document.querySelector("#preview");
  function draw(time) {
    library.forEach((v, i) => {
      const actor = actors[i];
      Object.assign(actor, {shape:v.shape, w:v.w, h:v.h, color:v.color, gait:i === slotIndex ? time / 1000 : 0});
      preview(canvases[i], actor);
      if (i === slotIndex) preview(live, actor);
    });
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}).catch(() => { statusText.textContent = "The spider preview artwork could not load."; });
