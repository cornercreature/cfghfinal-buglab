"use strict";
const paintNames = {flat:"Blend Paint", metal:"Metal", marker:"Marker", pencil:"Pencil", pixel:"Pixel"};
const letterGroups = {vowels:"AEIOU", consonants:"BCDFGHJKLMNPQRSTVWXYZ"};
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const digits = "0123456789";
const alphabetFood = alphabet + digits;
function validRule(rule) {
  return typeof rule === "string" && (Object.hasOwn(paintNames,rule) ||
    Object.hasOwn(letterGroups,rule) || /^[A-Z0-9]$/.test(rule) ||
    (/^(?:[A-Z]-[A-Z]|[0-9]-[0-9])$/.test(rule) && rule[0] < rule[2]));
}
function validDiet(diet) {
  return diet === "random" || (Array.isArray(diet) && diet.length >= 1 && diet.length <= 3 &&
    diet.every(validRule) && new Set(diet).size === diet.length);
}
function drawRules(pool, length) {
  return Array.from({length}, () =>
    pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
}
function randomDiet() {
  const symbols = Math.random() < 0.5 ? alphabet : digits;
  const start = Math.floor(Math.random()*(symbols.length-1));
  const end = start+1+Math.floor(Math.random()*(symbols.length-1-start));
  const pool = [...Object.keys(paintNames), ...Object.keys(letterGroups), ...alphabetFood, symbols[start]+"-"+symbols[end]];
  return drawRules(pool, 1+Math.floor(Math.random()*3));
}
function labelRule(rule) {
  return paintNames[rule] ?? ({vowels:"Vowels",consonants:"Consonants"})[rule] ?? rule.replace("-","–");
}
function dietTarget(b) {
  for (const rule of b.diet) {
    if (Object.hasOwn(paintNames,rule)) {
      if (b.paintBite?.type === rule && bitePointExists(b.paintBite)) return b.paintBite;
      const target = nearestFlatFood(b.x,b.y,Infinity,rule);
      if (target) {
        b.paintBite = randomPaintBite(target);
        return b.paintBite;
      }
      continue;
    }
    let best=null, distance=Infinity;
    for (const food of state.food) {
      const matches = letterGroups[rule]?.includes(food.letter) ||
        rule === food.letter || (rule.length===3 && food.letter>=rule[0] && food.letter<=rule[2]);
      if (!matches) continue;
      const d=(food.x-b.x)**2+(food.y-b.y)**2;
      if (d<distance) {distance=d;best=food;}
    }
    if (best) {
      b.paintBite = null;
      return best;
    }
  }
  b.paintBite = null;
  return null;
}

function dietDropdown(name, id, choices, selected, commit) {
  const field = document.createElement("span");
  field.className = "diet-dropdown";
  const input = document.createElement("input");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-label", name);
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", id);
  input.autocomplete = "off";
  input.spellcheck = false;
  input.defaultValue = choices.find(([value]) => value === selected)[1];

  const menu = document.createElement("div");
  menu.id = id;
  menu.className = "diet-options";
  menu.popover = "manual";
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-label", name);
  field.append(input, menu);
  let active;
  function highlight(option) {
    active?.classList.remove("highlight");
    active = option;
    if (active) {
      active.classList.add("highlight");
      input.setAttribute("aria-activedescendant", active.id);
      menu.scrollTop += Math.min(0, active.offsetTop - menu.scrollTop) +
        Math.max(0, active.offsetTop + active.offsetHeight - menu.scrollTop - menu.clientHeight);
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }
  function open(query = "") {
    menu.replaceChildren();
    for (const [value, text] of choices) {
      if (!text.toLowerCase().includes(query.trim().toLowerCase())) continue;
      const option = document.createElement("div");
      option.id = id + "-" + value;
      option.dataset.value = value;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", String(value === selected));
      option.textContent = text;
      menu.append(option);
    }
    if (!menu.childElementCount) menu.textContent = "No matches";
    const box = input.getBoundingClientRect();
    menu.dataset.anchorTop = box.top;
    menu.dataset.anchorLeft = box.left;
    const below = window.innerHeight - box.bottom - 6;
    const above = box.top - 6;
    const up = below < 180 && above > below;
    Object.assign(menu.style, {
      left: "0px",
      top: up ? "auto" : box.bottom + 4 + "px",
      bottom: up ? window.innerHeight - box.top + 4 + "px" : "auto",
      minWidth: Math.max(80, box.width) + "px",
      maxHeight: Math.min(220, up ? above : below) + "px"
    });
    menu.showPopover();
    menu.style.left = Math.max(4, Math.min(box.left, window.innerWidth - menu.offsetWidth - 4)) + "px";
    input.setAttribute("aria-expanded", "true");
    highlight(query ? menu.firstElementChild : menu.querySelector('[aria-selected="true"]'));
  }
  function close() {
    if (menu.matches(":popover-open")) menu.hidePopover();
    input.setAttribute("aria-expanded", "false");
    highlight(null);
    input.value = input.defaultValue;
  }
  function choose(option) {
    close();
    if (option && option.dataset.value !== selected) commit(option.dataset.value);
  }
  input.onclick = () => {
    if (!menu.matches(":popover-open")) {
      input.select();
      open();
    }
  };
  input.onfocus = () => input.select();
  input.oninput = () => open(input.value);
  input.onblur = close;
  input.onkeydown = event => {
    const visible = menu.matches(":popover-open");
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
        if (!visible) open();
        else if (event.key === "ArrowDown") highlight(active?.nextElementSibling ?? menu.firstElementChild);
        else highlight(active?.previousElementSibling ?? menu.lastElementChild);
        break;
      case "Enter":
        if (visible) choose(active);
        else open();
        break;
      case "Escape":
        if (!visible) return;
        close();
        break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  };
  menu.onmousedown = event => event.preventDefault(); // Keep keyboard focus in the search field.
  menu.onclick = event => {
    if (event.target.matches('[role="option"]')) choose(event.target);
  };
  return field;
}

// A scrolled or resized panel moves the field away from its open menu.
function dismissDietDropdown(event) {
  const menu = document.querySelector(".diet-options:popover-open");
  if (!menu || menu.contains(event.target)) return;
  const input = menu.previousElementSibling;
  const box = input.getBoundingClientRect();
  if (box.top !== Number(menu.dataset.anchorTop) || box.left !== Number(menu.dataset.anchorLeft)) input.blur();
}
document.addEventListener("scroll", dismissDietDropdown, true);
window.addEventListener("resize", () => document.querySelector(".diet-options:popover-open")?.previousElementSibling.blur());

// Both inspectors edit through a setter so a live spider never shares its list with a variety.
function showDietEditor(host, diet, change, lab) {
  host.replaceChildren();
  if (!change) {
    const hint = document.createElement("p");
    hint.className = "diet-hint";
    hint.textContent = "Select a spider on the canvas to edit its diet.";
    host.append(hint);
    return;
  }
  const rules=Array.isArray(diet)?diet:[];
  const list=document.createElement("ol");
  host.append(list);
  function button(parent,text,fn,label) {
    const el=document.createElement("button");
    el.type="button";el.textContent=text;el.onclick=fn;
    if(label) el.setAttribute("aria-label",label);
    parent.append(el);return el;
  }
  function reorder(from,to) {
    if(from===to || from<0 || to<0 || from>=rules.length || to>=rules.length) return;
    const next=rules.slice(); next.splice(to,0,next.splice(from,1)[0]); change(next);
  }
  let dragged=-1;
  rules.forEach((rule,i)=>{
    const row=document.createElement("li");
    row.draggable=true;
    row.ondragstart=e=>{dragged=i;e.dataTransfer.setData("text/plain",rule);};
    row.ondragend=()=>{dragged=-1;};
    row.ondragover=e=>{if(dragged>=0)e.preventDefault();};
    row.ondrop=e=>{e.preventDefault();reorder(dragged,i);};
    const other = rules.filter((_,index)=>index!==i);
    const rankedFields = document.createElement("div");
    rankedFields.className = "diet-ranked-fields";
    const fields = document.createElement("div");
    fields.className = "diet-fields";
    rankedFields.append((i+1)+".", fields);
    row.append(rankedFields);
    function combobox(label, options, selected, update, disabled) {
      const name = label+" at rank "+(i+1);
      const id = (lab ? "birth" : "selected")+"-diet-"+i+"-"+label.replaceAll(" ","-");
      const choices = options.filter(([value]) => !disabled(value));
      fields.append(dietDropdown(name, id, choices, selected, value => {
        const next = rules.slice();
        next[i] = update(value);
        change(next);
        host.querySelector('[aria-label="'+name+'"]')?.focus({preventScroll:true});
      }));
    }
    const numeric = digits.includes(rule[0]);
    let kind = rule;
    if (rule.length === 1) kind = numeric ? "digit" : "letter";
    if (rule.includes("-")) kind = numeric ? "digitRange" : "range";
    const kinds = ["vowels","consonants","letter","range","digit","digitRange",...Object.keys(paintNames)];
    combobox("Food preference", kinds.map(key=>[key,
      ({letter:"Single letter",range:"Letter range",digit:"Single digit",digitRange:"Digit range"})[key] ?? labelRule(key)]), kind, key=>{
      if (key==="letter") return Array.from(alphabet).find(ch=>!other.includes(ch));
      if (key==="range") return ["A-J","A-M","A-Z"].find(range=>!other.includes(range));
      if (key==="digit") return Array.from(digits).find(ch=>!other.includes(ch));
      if (key==="digitRange") return ["0-9","0-4","5-9"].find(range=>!other.includes(range));
      return key;
    }, key=>other.includes(key));
    const choices = Array.from(numeric ? digits : alphabet, ch=>[ch,ch]);
    if (kind==="letter" || kind==="digit") {
      combobox(numeric ? "Digit" : "Letter", choices, rule, ch=>ch, ch=>other.includes(ch));
    } else if (kind==="range" || kind==="digitRange") {
      combobox(numeric ? "First digit" : "First letter", choices, rule[0], ch=>ch+"-"+rule[2],
        ch=>ch>=rule[2] || other.includes(ch+"-"+rule[2]));
      fields.append("–");
      combobox(numeric ? "Last digit" : "Last letter", choices, rule[2], ch=>rule[0]+"-"+ch,
        ch=>ch<=rule[0] || other.includes(rule[0]+"-"+ch));
    }
    const actions = document.createElement("div");
    actions.className = "diet-row-actions";
    row.append(actions);
    button(actions,"↑",()=>reorder(i,i-1),"Move "+labelRule(rule)+" up").disabled=i===0;
    button(actions,"↓",()=>reorder(i,i+1),"Move "+labelRule(rule)+" down").disabled=i===rules.length-1;
    button(actions,"×",()=>change(rules.filter((_,j)=>i!==j)),"Remove "+labelRule(rule)).disabled=!lab && rules.length===1;
    list.append(row);
  });
  button(host,"Add",()=>{
    const choice = ["vowels","consonants",...Object.keys(paintNames)].find(rule=>!rules.includes(rule));
    change([...rules,choice]);
    host.querySelectorAll("li")[rules.length]?.querySelector("input")?.focus();
  }).disabled = rules.length>=3;
  const random = button(host,"Randomize",()=>change(lab ? "random" : randomDiet()));
  if (lab) {
    random.title = "Generate a random diet at each birth";
    random.setAttribute("aria-pressed",String(diet==="random"));
  }
  if (diet==="random") list.textContent="Random at each birth";
}
