import type { AttendanceStatus } from "../types";
import { h, raw, esc, Safe } from "../ui/h";
import { btn, domainChip, empty, eyebrow, hl, notice, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { form } from "../ui/forms";
import { mySquads, squadMembers } from "../logic/access";
import { effectiveRequirements } from "../logic/readiness";
import { fmtFull, fmtShort } from "../logic/dates";
import { fullName } from "../logic/summary";
import type { Ctx } from "./ctx";
import { plural } from "./ctx";

export const att = () => form("att", { squadId: "", date: "", start: "15:30", end: "17:00", location: "", skills: [] as string[], status: {} as Record<string, AttendanceStatus>, done: null as null | { text: string; queued: boolean; detail: string } });

export function chooseSquad(c: Ctx, squadId: string) {
  const f = att();
  const sess = c.data.sessions.filter((s) => s.squadId === squadId && s.date >= c.today).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  f.squadId = squadId; f.date = sess?.date ?? c.today; f.start = sess?.start ?? "15:30"; f.end = sess?.end ?? "17:00"; f.location = sess?.location ?? ""; f.skills = sess ? [...sess.skillCodes] : []; f.done = null;
  f.status = Object.fromEntries(squadMembers(c.data, squadId).map((s) => [s.id, "present"]));
}
const OPTS: [AttendanceStatus, string][] = [["present", "Present"], ["late", "Late"], ["absent", "Absent"], ["excused", "Excused"]];

export function attendanceView(c: Ctx): Safe {
  const d = c.data;
  const f = att();
  const squads = c.me.role === "teacher" ? mySquads(d, c.me) : d.squads.filter((s) => s.seasonId === d.seasons[d.seasons.length - 1].id);
  const sq = d.squads.find((s) => s.id === f.squadId);
  const members = sq ? squadMembers(d, sq.id) : [];
  const notPresent = members.filter((m) => f.status[m.id] && f.status[m.id] !== "present").length;
  const existing = sq ? d.sessions.find((s) => s.squadId === sq.id && s.date === f.date && d.attendance.some((a) => a.sessionId === s.id)) : undefined;
  const skillOpts = sq ? [...new Map(d.targets.filter((t) => t.squadId === sq.id).flatMap((t) => effectiveRequirements(d, d.editions.find((e) => e.id === t.editionId)!)).map((r) => [r.skill.code, r.skill])).values()].slice(0, 12) : [];
  return h`
    <header class="page-head">${eyebrow("Record")}<h1>Take ${hl("attendance")}</h1><p>Choose the squad, check the time, then tap anyone who was not there. This works offline and syncs later.</p></header>
    ${f.done ? h`<section class="panel" aria-live="polite">${notice(f.done.queued ? "warn" : "ok", f.done.text, f.done.detail)}<div class="row mt">${btn("Take another register", { act: "att-again", ic: "clipboard" })}<a class="btn" href="#squad-${f.squadId}">${icon("squad", 16)}<span>Open the squad</span></a></div></section><div class="mt"></div>` : ""}
    <div class="steps">
    <section class="panel"><h2><span class="step-n">1</span>Which squad?</h2>
      ${squads.length ? h`<div class="squad-pick" role="group" aria-label="Squads">${squads.map((s) => { const sess = d.sessions.find((x) => x.squadId === s.id && x.date === c.today); const taken = sess && d.attendance.some((a) => a.sessionId === sess.id); return raw(`<button type="button" class="tap" data-act="att-squad" data-id="${s.id}" aria-pressed="${f.squadId === s.id}" data-fid="as-${s.id}"><strong>${esc(s.name)}</strong>${domainChip(s.discipline, { size: "sm" }).v}<span class="small muted">${squadMembers(d, s.id).length} students${sess ? ` · today ${sess.start}${taken ? ", register taken" : ", not taken yet"}` : ""}</span></button>`); })}</div>` : empty("You are not coaching a squad", "A programme admin adds coaches to squads.")}</section>
    ${sq ? h`
    <section class="panel"><h2><span class="step-n">2</span>When and where?</h2>
      <div class="gridform"><div class="field"><label for="att-date">Date</label><input id="att-date" type="date" data-input="form" data-form="att" data-key="date" value="${f.date}"></div>
      <div class="field"><label for="att-start">Starts</label><input id="att-start" type="time" data-input="form" data-form="att" data-key="start" value="${f.start}"></div>
      <div class="field"><label for="att-end">Ends</label><input id="att-end" type="time" data-input="form" data-form="att" data-key="end" value="${f.end}"></div>
      <div class="field"><label for="att-loc">Place</label><input id="att-loc" type="text" data-input="form" data-form="att" data-key="location" value="${f.location}" placeholder="e.g. Robotics lab"></div></div>
      ${existing ? h`<div class="mt">${notice("warn", "A register is already saved for this session", "Saving again replaces it. Nothing is duplicated.")}</div>` : ""}
      ${skillOpts.length ? h`<fieldset class="mt"><legend>Skills you practised <span class="tag outline">optional</span></legend><p class="hint">Adding them helps plan the next sessions. Practising a skill does not count as showing it.</p><div class="chips mt-s">${skillOpts.map((k) => raw(`<button type="button" class="chip plain" data-act="att-skill" data-code="${k.code}" aria-pressed="${f.skills.includes(k.code)}">${esc(k.parentEn)}</button>`))}</div></fieldset>` : ""}</section>
    <section class="panel"><h2><span class="step-n">3</span>Who was there?</h2><p class="hint">Everyone starts as present. Tap anyone who was late, absent or excused.</p>
      <div class="row mt-s"><button type="button" class="btn sm" data-act="att-all">${icon("check", 16)}<span>Mark all present</span></button><span class="small" role="status" aria-live="polite">Not present: <strong>${notPresent}</strong> of ${members.length}</span></div>
      <div class="mt-s">${members.map((m) => h`<div class="reg-row"><span><strong>${fullName(m)}</strong><span class="small muted"> · Year ${m.year}</span></span><span class="seg" role="group" aria-label="${fullName(m)}">${OPTS.map(([k, l]) => raw(`<button type="button" class="${k}" data-act="att-set" data-id="${m.id}" data-status="${k}" data-fid="ar-${m.id}-${k}" aria-pressed="${f.status[m.id] === k}">${l}</button>`))}</span></div>`)}</div></section>` : ""}
    </div>
    ${sq ? h`<div class="actionbar"><span class="grow small muted">${sq.name}, ${fmtFull(f.date)}, ${f.start}. ${members.length - notPresent} there, ${notPresent} not present.</span>${btn("Save attendance", { act: "att-save", kind: "primary", ic: "check", id: "att-save" })}</div>` : ""}`;
}
void tag; void fmtShort; void plural;
