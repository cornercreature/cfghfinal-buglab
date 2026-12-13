"use strict";
const tutorialSteps = [
  {title:"Lab & Tank", panels:["lab","tank"], anchor:"[data-name=tank]", action:"spawn",
    copy:"To start, either pick a spider or build one. Then click the canvas to spawn it.\n\nBug lab lets you name a spider, choose its shape, color, and diet, and save by adding to tank.",
    task:"Spawn a spider to continue."},
  {title:"Select", panels:["diet","color"], spider:true, anchor:"[data-name=diet]", action:"select",
    copy:"click bug to select"},
  {title:"Food", panels:["food","diet"], anchor:"[data-name=food]", action:"food",
    copy:"Press F to or toggle button switch Food on or off. A spider pursues its highest-ranked available food and idles when nothing matches. Its Diet window shows its preferences.",
    task:"Click or drag on the canvas to put down letters or paint."},
  {title:"Navigate canvas", panels:[], anchor:"#cameraTools", action:"navigate",
    copy:"Scroll to zoom at the pointer. Hold Space and drag, middle-drag, or use Pan to move around. Click the percentage to return to 100%.",
    task:"Change the zoom or pan the canvas."},
  {title:"Pick up & damage", panels:[], spider:true, action:"drop",
    copy:"Hold a spider until the ring turns amber, then drag. The timer keeps running while you carry it. Drop before the ring fills to avoid damage.\n\nWarning: Too much damage and the spider will die!",
    task:"Pick up a spider, move it, and release. If needed, click empty canvas to spawn one."},
  {title:"Essential oil", panels:[], anchor:"#oilMode", action:"oil",
    copy:"Essential oil erases marks and repels spiders. Once the oil fades, spiders can draw across that area again.",
    task:"Drag the oil eraser across the canvas."},
  {title:"Reset & photography", panels:["photo"], anchor:"[data-name=photo]", action:"photo",
    copy:"The curved arrow clears the canvas and keeps your tank. The Download window saves a PNG with spiders shown or hidden.",
    task:"Use Download PNG to photograph your drawing, or use Reset to clear it."},
];
const tutorialCard = $("tutorial");
const tutorialKey = "buglab-tutorial-shown-v1";
let tutorialIndex = -1, tutorialBug = null, tutorialDone = false, lastCardPosition = 0;

function tutorialSeen() {
  try { return localStorage.getItem(tutorialKey) === "1"; } catch { return false; }
}
function startTutorial() {
  try { localStorage.setItem(tutorialKey,"1"); } catch {}
  tutorialBug = null;
  showTutorialStep(0);
}
function closeTutorialTools() {
  closeAllTools();
  if (state.oilMode) $("oilMode").click();
  if ($("panTool").ariaPressed === "true") $("panTool").click();
}
function showTutorialStep(index) {
  closeTutorialTools();
  tutorialIndex = index;
  tutorialDone = false;
  const step = tutorialSteps[index];
  $("foodMode").classList.toggle("tutorial-highlight", step?.action === "food");
  if (!step) {
    tutorialIndex = -1;
    tutorialBug = null;
    tutorialCard.hidden = true;
    document.querySelector('[data-tool="help"]').focus({preventScroll:true});
    return;
  }
  for (const name of step.panels) setOpen(name,true);
  if (step.panels.includes("color")) syncPicker();
  else if (step.panels.includes("diet")) syncDiet();
  if (step.action === "oil") $("oilMode").click();
  tutorialCard.hidden = false;
  $("tutorialProgress").textContent = (index+1) + " of " + tutorialSteps.length;
  $("tutorialTitle").textContent = step.title;
  $("tutorialCopy").textContent = step.copy;
  $("tutorialTask").textContent = step.task ?? "";
  $("tutorialBack").disabled = index === 0;
  $("tutorialNext").disabled = true;
  $("tutorialNext").textContent = index === tutorialSteps.length-1 ? "Finish" : "Next";
  positionTutorial(performance.now(),true);
  $("tutorialTitle").focus({preventScroll:true});
}
function tutorialAction(action, bug) {
  const step = tutorialSteps[tutorialIndex];
  if (!step || tutorialDone) return;
  if (action !== step.action && !(step.action === "photo" && action === "reset")) return;
  if (bug) tutorialBug = bug;
  tutorialDone = true;
  $("tutorialNext").disabled = false;
  $("tutorialTask").textContent = "Step complete.";
}
function tutorialAnchor(step) {
  if (step.spider) {
    const bug = [tutorialBug,state.selected,...state.bugs].find(b => b && b.action !== "dead" &&
      state.bugs.includes(b) && b.x >= camera.x && b.x <= camera.x+W/camera.zoom &&
      b.y >= camera.y && b.y <= camera.y+H/camera.zoom);
    if (bug) {
      const r = Math.max(22,Math.max(bug.w,bug.h)*bug.scale*camera.zoom*0.65);
      return new DOMRect((bug.x-camera.x)*camera.zoom-r,(bug.y-camera.y)*camera.zoom-r,2*r,2*r);
    }
  }
  const el = step.anchor && document.querySelector(step.anchor);
  return (el && !el.hidden ? el : $("cameraTools")).getBoundingClientRect();
}
function positionTutorial(ms, force = false) {
  if (tutorialIndex < 0 || (!force && ms-lastCardPosition < 100)) return;
  lastCardPosition = ms;
  // Keep navigation under the pointer when the tracked spider is walking.
  if (!force && tutorialCard.matches(":hover") && tutorialCard.offsetLeft+tutorialCard.offsetWidth <= W &&
      tutorialCard.offsetTop+tutorialCard.offsetHeight <= H) return;
  const r = tutorialAnchor(tutorialSteps[tutorialIndex]);
  const w = tutorialCard.offsetWidth, h = tutorialCard.offsetHeight, gap = 10;
  const placements = [
    [r.right+gap,r.top], [r.left-w-gap,r.top], [r.left,r.bottom+gap], [r.left,r.top-h-gap]
  ];
  let best = Infinity;
  for (const [left,top] of placements) {
    const x = clamp(left,gap,Math.max(gap,W-w-gap)), y = clamp(top,gap,Math.max(gap,H-h-gap));
    const overlap = Math.max(0,Math.min(x+w,r.right)-Math.max(x,r.left)) *
      Math.max(0,Math.min(y+h,r.bottom)-Math.max(y,r.top));
    if (overlap >= best) continue;
    best = overlap;
    tutorialCard.style.left = x+"px";
    tutorialCard.style.top = y+"px";
    if (!overlap) break;
  }
}
$("tutorialBack").onclick = () => showTutorialStep(tutorialIndex-1);
$("tutorialNext").onclick = () => { if (tutorialDone) showTutorialStep(tutorialIndex+1); };
$("tutorialSkip").onclick = () => showTutorialStep(-1);
