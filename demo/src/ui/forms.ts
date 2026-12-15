/** Small shared form state for the multi-step teacher screens, and the skill picker (search by everyday words). */
import type { Skill } from "../types";
import { Safe, esc, h, join, raw } from "./h";
import { domainChip } from "./components";
import { icon } from "./icons";

export const forms: Record<string, Record<string, any>> = {};
export const form = (name: string, init: Record<string, any> = {}) => (forms[name] ??= { ...init });
export const resetForm = (name: string) => { delete forms[name]; };

const SYN: Record<string, string> = { loops: "repeat", loop: "repeat", teamwork: "team", robots: "robot", sensors: "sensor", coding: "program", code: "program", present: "presenting", maths: "math", ai: "artificial", build: "build" };
const stem = (w: string) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w);
export function searchSkills(skills: Skill[], q: string, limit = 8): Skill[] {
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean).map((t) => stem(SYN[t] ?? t));
  if (!toks.length) return [];
  const scored = skills.map((k) => {
    const hay = `${k.name} ${k.parentEn} ${k.strand} ${k.domain} ${k.code}`.toLowerCase();
    const pe = k.parentEn.toLowerCase();
    let score = 0;
    for (const t of toks) { if (!hay.includes(t)) return { k, score: -1 }; score += pe.includes(t) ? 3 : 1; }
    return { k, score };
  }).filter((x) => x.score > 0);
  return scored.sort((a, b) => b.score - a.score || (a.k.code < b.k.code ? -1 : 1)).slice(0, limit).map((x) => x.k);
}

export const pickers: Record<string, { q: string; code: string }> = {};
export const picker = (id: string) => (pickers[id] ??= { q: "", code: "" });

export function pickResults(skills: Skill[], id: string): Safe {
  const p = picker(id);
  if (!p.q.trim()) return h`<p class="hint">Type a few everyday words, for example <em>loops</em>, <em>sensors</em>, <em>teamwork</em> or <em>presenting</em>.</p>`;
  const res = searchSkills(skills, p.q);
  if (!res.length) return h`<p class="hint" role="status">No skill matches that search. Try a shorter word.</p>`;
  return h`<div class="pickres" role="list" aria-label="Matching skills">${res.map((k) => raw(`<button type="button" class="tap" role="listitem" data-act="pick-skill" data-picker="${esc(id)}" data-code="${k.code}" data-fid="pick-${k.code}"><span style="flex:1;min-width:0"><strong>${esc(k.name)}</strong><br><span class="small muted">Parents see: ${esc(k.parentEn)} · ${esc(k.code)}</span></span>${domainChip(k.domain, { size: "sm" }).v}</button>`))}</div>`;
}
export function pickedHtml(skills: Skill[], id: string): Safe {
  const k = skills.find((x) => x.code === picker(id).code);
  return k ? h`<div class="notice ok">${icon("circleCheck", 20)}<div class="nb"><strong>${k.name}</strong><span class="small muted" style="display:block">Parents see: ${k.parentEn}<br>${k.code} · ${k.strand}</span> ${domainChip(k.domain, { size: "sm" })}</div></div>` : h`<span></span>`;
}
export function skillPicker(skills: Skill[], id: string, label: string): Safe {
  const p = picker(id);
  return h`<div class="field"><label for="pk-${id}">${label}</label><input id="pk-${id}" type="search" autocomplete="off" data-input="skillpick" data-picker="${id}" value="${p.q}" placeholder="Search the skills list, e.g. loops, sensors, teamwork"><div id="pick-sel-${id}" aria-live="polite">${pickedHtml(skills, id)}</div><div id="pick-res-${id}">${pickResults(skills, id)}</div></div>`;
}
void join;
