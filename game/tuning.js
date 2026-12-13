"use strict";
const params = new URLSearchParams(location.search);
const pageMode = params.has("tuning")
  ? "tuning"
  : params.has("preview")
    ? "preview"
    : "plate";
const tuningKey = "buglab-tuning-v1";
const defaults = {
  nudge: 0.4,
  light: 0.8,
  serious: 1.8,
  death: 2.8,
};
const timingKeys = ["nudge", "light", "serious", "death"];
function readTuning() {
  try {
    const values = JSON.parse(localStorage.getItem(tuningKey));
    if (
      values &&
      timingKeys.every(
        (k, i) =>
          Number.isFinite(values[k]) &&
          values[k] >= 0.05 &&
          values[k] <= 6 &&
          (!i || values[k] - values[timingKeys[i - 1]] >= 0.04999),
      )
    )
      return values;
  } catch {}
  return { ...defaults };
}
let tuning = readTuning();
function injuredCutoff() {
  return tuning.nudge + (tuning.light - tuning.nudge) * 0.625;
}
window.addEventListener("storage", (e) => {
  if (e.key === tuningKey || e.key === null) {
    tuning = readTuning();
  }
});
function setupWorkbench(main) {
  main.querySelector("#trialRun").onclick = () => {
    const frame = document.createElement("iframe");
    frame.title = "Interactive spider test plate";
    frame.src = "?preview";
    main.querySelector("#trialHost").replaceChildren(frame);
    fitWindow(main);
  };
}
