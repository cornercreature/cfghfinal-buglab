"use strict";
const paintNames = {flat:"Flat Color", metal:"Metal", marker:"Marker", pencil:"Pencil", pixel:"Pixel"};
const letterGroups = {vowels:"AEIOU", consonants:"BCDFGHJKLMNPQRSTVWXYZ"};
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
function validRule(rule) {
  return typeof rule === "string" && (Object.hasOwn(paintNames,rule) ||
    Object.hasOwn(letterGroups,rule) || /^[A-Z]$/.test(rule) ||
    (/^[A-Z]-[A-Z]$/.test(rule) && rule[0] < rule[2]));
}
function validDiet(diet) {
  return diet === "random" || (Array.isArray(diet) && diet.length >= 1 && diet.length <= 3 &&
    diet.every(validRule) && new Set(diet).size === diet.length);
}
function drawRules(pool, length) {
  return Array.from({length}, () =>
    pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
}
function starterDiet(previous) {
  const textures = Object.keys(paintNames);
  const fresh = textures.filter(rule => !previous.includes(rule));
  const choices = drawRules(fresh, Math.min(3, fresh.length));
  const returning = textures.filter(rule => previous.includes(rule));
  choices.push(...drawRules(returning, 3-choices.length));
  return drawRules(choices, 3);
}
function randomDiet() {
  const start = Math.floor(Math.random()*25);
  const end = start+1+Math.floor(Math.random()*(25-start));
  const pool = [...Object.keys(paintNames), ...Object.keys(letterGroups), ...alphabet, alphabet[start]+"-"+alphabet[end]];
  return drawRules(pool, 1+Math.floor(Math.random()*3));
}
function labelRule(rule) {
  return paintNames[rule] ?? ({vowels:"Vowels",consonants:"Consonants"})[rule] ?? rule.replace("-","–");
}
function dietTarget(b) {
  for (const rule of b.diet) {
    if (Object.hasOwn(paintNames,rule)) {
      const target = nearestFlatFood(b.x,b.y,Infinity,rule);
      if (target) return target;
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
    if (best) return best;
  }
  return null;
}

// Both inspectors edit through a setter so a live spider never shares its list with a variety.
function showDietEditor(host, diet, change, lab) {
  host.replaceChildren();
  if (!change) { host.textContent="Select a spider on the canvas to edit its diet."; return; }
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
    row.append((i+1)+". "+labelRule(rule)+" ");
    button(row,"↑",()=>reorder(i,i-1),"Move "+labelRule(rule)+" up").disabled=i===0;
    button(row,"↓",()=>reorder(i,i+1),"Move "+labelRule(rule)+" down").disabled=i===rules.length-1;
    button(row,"×",()=>change(rules.filter((_,j)=>i!==j)),"Remove "+labelRule(rule)).disabled=!lab && rules.length===1;
    list.append(row);
  });
  const select=document.createElement("select");
  select.setAttribute("aria-label","Food preference");
  for(const key of ["vowels","consonants","letter","range",...Object.keys(paintNames)]) {
    const opt=new Option(({letter:"Single letter",range:"Letter range"})[key]??labelRule(key),key);
    opt.disabled=rules.includes(key);select.add(opt);
  }
  select.selectedIndex=Array.from(select.options).findIndex(o=>!o.disabled);
  host.append(select);
  function letter(label,initial) {
    const el=document.createElement("select");el.setAttribute("aria-label",label);
    for(const ch of alphabet) el.add(new Option(ch,ch));
    el.value=initial;host.append(el);return el;
  }
  const first=letter("First letter","A"),last=letter("Last letter","J");
  function selectedRule() {
    if(select.value==="range") return first.value+"-"+last.value;
    return select.value==="letter"?first.value:select.value;
  }
  const add=button(host,"Add choice",()=>change([...rules,selectedRule()]));
  function refresh() {
    first.hidden=!["letter","range"].includes(select.value);
    last.hidden=select.value!=="range";
    add.disabled=rules.length>=3 || !validRule(selectedRule()) || rules.includes(selectedRule());
  }
  first.onchange=last.onchange=select.onchange=refresh;refresh();
  const random=button(host,lab?"Random at birth":"Randomize diet",()=>change(lab?"random":randomDiet()));
  if(lab) random.setAttribute("aria-pressed",String(diet==="random"));
  if(diet==="random") list.textContent="Random at each birth";
}
