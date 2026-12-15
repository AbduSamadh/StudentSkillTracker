import type { Level, Student } from "../types";
import { h, raw, esc, join, Safe } from "../ui/h";
import { btn, empty, eyebrow, hl, levelPill, notice, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { form, skillPicker, picker } from "../ui/forms";
import { mySquads, scopedStudents, squadMembers } from "../logic/access";
import { nextEditionFor, fullName, squadsOfStudent } from "../logic/summary";
import { readinessFor } from "../logic/readiness";
import type { Ctx } from "./ctx";
import { plural } from "./ctx";

export const LEVEL_HELP: Record<number, string> = { 1: "Starting to show it, with help", 2: "Shows it with some support", 3: "Does it confidently on their own", 4: "Does it at a high level and can help others" };
export const LEVEL_WORD = ["", "Emerging", "Developing", "Secure", "Advanced"];

export const rec = () => form("record", { level: 3, students: [] as string[], note: "", squad: "" });
export const saved = { v: null as null | { items: { id: string; name: string; before: number | null; after: number | null; ed: string }[]; skill: string; level: number; queued: boolean } };

export function readinessSnapshot(c: Ctx, ids: string[]) {
  const out = new Map<string, { pct: number | null; ed: string }>();
  for (const id of ids) {
    const sq = squadsOfStudent(c.data, id);
    const ed = sq.map((q) => nextEditionFor(c.data, q.id, c.today)).filter(Boolean).sort((a, b) => (a!.startsOn < b!.startsOn ? -1 : 1))[0];
    out.set(id, ed ? { pct: readinessFor(c.data, id, ed).percent, ed: ed.name } : { pct: null, ed: "" });
  }
  return out;
}

export function recordView(c: Ctx): Safe {
  const d = c.data;
  const f = rec();
  const squads = c.me.role === "teacher" ? mySquads(d, c.me) : d.squads.filter((s) => s.seasonId === d.seasons[d.seasons.length - 1].id);
  const pool: Student[] = f.squad ? squadMembers(d, f.squad) : (c.me.role === "teacher" ? scopedStudents(d, c.me) : []);
  const sel = new Set<string>(f.students);
  const k = d.skills.find((x) => x.code === picker("record").code);
  const sv = saved.v;
  return h`
    <header class="page-head">${eyebrow("Record")}<h1>${hl("Record")} skills</h1><p>Saw students show a skill? Choose the skill and how well, then tap the students who showed it. It counts straight away, under your name.</p></header>
    ${sv ? h`<section class="panel" aria-live="polite">${notice("ok", sv.queued ? "Saved on this device" : `Saved: ${sv.skill}, ${LEVEL_WORD[sv.level]}, for ${plural(sv.items.length, "student")}`, sv.queued ? "It will be added to the records when the signal is back." : "It is verified under your name and in the Activity log.")}
      ${!sv.queued ? h`<p class="eyebrow mt">Readiness now</p><ul class="list">${sv.items.map((i) => h`<li><div class="li-main"><strong>${i.name}</strong><span class="li-sub">${i.ed || "Not entered in an event"}</span></div>${i.before !== null ? h`<span class="tnum">${i.before}% → <strong>${i.after}%</strong></span>${(i.after ?? 0) > (i.before ?? 0) ? tag("Went up", "ok", "trend") : tag("No change: it was not one of this event's skills, or already met", "outline")}` : ""}</li>`)}</ul>` : ""}</section><div class="mt"></div>` : ""}
    <div class="steps">
    <section class="panel"><h2><span class="step-n">1</span>Which skill did you see?</h2>${skillPicker(d.skills, "record", "Search the skills list")}</section>
    <section class="panel"><h2><span class="step-n">2</span>How well?</h2><fieldset><legend class="sr-only">Level</legend><div class="stack-v" style="gap:8px">${[1, 2, 3, 4].map((l) => raw(`<label class="levelopt"><input type="radio" name="rec-level" data-input="form" data-form="record" data-key="level" data-num="1" value="${l}"${f.level === l ? " checked" : ""}><span><strong>${LEVEL_WORD[l]}</strong><br><span class="muted">${LEVEL_HELP[l]}</span></span></label>`))}</div></fieldset></section>
    <section class="panel"><h2><span class="step-n">3</span>Who showed it?</h2>
      <div class="chips" role="group" aria-label="Squad">${squads.map((s) => raw(`<button type="button" class="chip plain" data-act="rec-squad" data-id="${s.id}" aria-pressed="${f.squad === s.id}">${esc(s.name)}</button>`))}${f.squad ? raw(`<button type="button" class="chip plain" data-act="rec-squad" data-id="">All my squads</button>`) : ""}</div>
      ${pool.length ? h`<div class="row mt-s"><button type="button" class="btn sm" data-act="rec-all" data-fid="rec-all">${icon("check", 16)}<span>Select everyone shown</span></button><button type="button" class="btn sm" data-act="rec-none">Clear</button><span class="small muted" role="status">Selected: ${sel.size} of ${pool.length}</span></div>
      <div class="tapgrid mt-s">${pool.map((s) => raw(`<button type="button" class="tap" data-act="rec-tap" data-id="${s.id}" data-fid="rt-${s.id}" aria-pressed="${sel.has(s.id)}"><span class="box">${sel.has(s.id) ? icon("check", 14).v : ""}</span><span>${esc(fullName(s))}<br><span class="small muted">Year ${s.year}</span></span></button>`))}</div>` : empty("No students to show", "You can record skills for students in your squads.")}</section>
    <section class="panel"><h2><span class="step-n">4</span>What did you see? <span class="tag outline">optional</span></h2><div class="field"><label for="rec-note" class="sr-only">What you saw</label><textarea id="rec-note" data-input="form" data-form="record" data-key="note" placeholder="e.g. fixed the sensor reading without help">${f.note}</textarea></div></section>
    </div>
    <div class="actionbar" role="region" aria-label="Save"><span class="grow" id="rec-msg" role="alert" class="small"></span><span class="small muted">${k ? `${k.parentEn}, ${LEVEL_WORD[f.level]}` : "No skill chosen yet"} · ${plural(sel.size, "student")}</span>${btn(`Save for ${plural(sel.size, "student")}`, { act: "rec-save", kind: "primary", ic: "check", id: "rec-save" })}</div>`;
}
void levelPill; void join;
