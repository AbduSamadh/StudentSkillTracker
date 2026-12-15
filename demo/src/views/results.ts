import { h, raw, esc, Safe } from "../ui/h";
import { btn, domainChip, empty, eyebrow, hl, notice, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { form } from "../ui/forms";
import { mySquads, squadMembers } from "../logic/access";
import { fullName } from "../logic/summary";
import { FLAG_TEXT } from "../logic/performance";
import { fmtDate } from "../logic/dates";
import type { Ctx } from "./ctx";
import { plural } from "./ctx";

export const rs = () => form("result", { squadId: "", editionId: "", students: [] as string[], entry: "", placement: "", field: "", score: "", max: "", rubric: {} as Record<string, string>, award: "", feedback: "", more: false, done: null as null | { id: string } });

export function chooseResultSquad(c: Ctx, id: string) {
  const f = rs();
  f.squadId = id; f.students = squadMembers(c.data, id).map((s) => s.id); f.editionId = ""; f.entry = c.data.squads.find((s) => s.id === id)?.name ?? ""; f.done = null;
  const eds = c.data.targets.filter((t) => t.squadId === id).map((t) => c.data.editions.find((e) => e.id === t.editionId)!).filter((e) => e.startsOn <= c.today).sort((a, b) => (a.startsOn < b.startsOn ? 1 : -1));
  f.editionId = eds[0]?.id ?? "";
}

export function resultsView(c: Ctx): Safe {
  const d = c.data, f = rs();
  const squads = c.me.role === "teacher" ? mySquads(d, c.me) : d.squads.filter((s) => s.seasonId === d.seasons[d.seasons.length - 1].id);
  const sq = d.squads.find((s) => s.id === f.squadId);
  const members = sq ? squadMembers(d, sq.id) : [];
  const eds = sq ? d.editions.filter((e) => e.startsOn <= addWeek(c.today)).sort((a, b) => (a.startsOn < b.startsOn ? 1 : -1)) : [];
  const targeted = new Set(sq ? d.targets.filter((t) => t.squadId === sq.id).map((t) => t.editionId) : []);
  const ed = d.editions.find((e) => e.id === f.editionId);
  const sel = new Set<string>(f.students);
  const done = f.done ? d.results.find((r) => r.id === f.done!.id) : undefined;
  const proposedN = done ? d.awards.filter((a) => a.resultId === done.id && a.status === "proposed").length : 0;
  return h`
    <header class="page-head">${eyebrow("Record")}<h1>Record a competition ${hl("result")}</h1><p>Enter how a team or student did. Judges' scores can also suggest skills, which a teacher then approves.</p></header>
    ${done ? h`<section class="panel" aria-live="polite">${notice("ok", `Result saved: ${done.entryName}`, h`<p>${done.placement && done.fieldSize ? `${done.placement} of ${done.fieldSize}` : done.placement ? `Place ${done.placement}` : "No place recorded"}${done.index !== null ? `, performance index ${done.index.toFixed(1)}` : ""}. It is released to families only when an admin releases it.</p>`)}
      ${done.flags.length ? h`<div class="mt">${notice("warn", "Data-quality flag: no performance index", `${FLAG_TEXT[done.flags[0]]} Nothing is guessed; add the field size later and the index appears.`, "flag")}</div>` : ""}
      ${proposedN ? h`<div class="mt">${notice("info", `${plural(proposedN, "skill")} suggested by the judges' scores`, h`<p>Scores at or above the rubric threshold suggest skills. They count once approved.</p><a href="#approve-skills">Go to Approve skills</a>`)}</div>` : ""}
      <div class="row mt">${btn("Record another", { act: "rs-again", ic: "medal" })}</div></section><div class="mt"></div>` : ""}
    <div class="steps">
    <section class="panel"><h2><span class="step-n">1</span>Which squad?</h2><div class="squad-pick">${squads.map((s) => raw(`<button type="button" class="tap" data-act="rs-squad" data-id="${s.id}" aria-pressed="${f.squadId === s.id}" data-fid="rq-${s.id}"><strong>${esc(s.name)}</strong>${domainChip(s.discipline, { size: "sm" }).v}</button>`))}</div></section>
    ${sq ? h`
    <section class="panel"><h2><span class="step-n">2</span>Which competition?</h2><div class="field"><label for="rs-ed">Event</label><select id="rs-ed" data-input="form" data-form="result" data-key="editionId" data-rerender="1"><option value="">Choose a competition</option>${eds.map((e) => raw(`<option value="${e.id}"${f.editionId === e.id ? " selected" : ""}>${esc(e.name)}${targeted.has(e.id) ? " (your squad's event)" : ""}</option>`))}</select></div></section>
    <section class="panel"><h2><span class="step-n">3</span>Who took part?</h2><div class="tapgrid">${members.map((s) => raw(`<button type="button" class="tap" data-act="rs-tap" data-id="${s.id}" aria-pressed="${sel.has(s.id)}" data-fid="rt-${s.id}"><span class="box">${sel.has(s.id) ? icon("check", 14).v : ""}</span><span>${esc(fullName(s))}</span></button>`))}</div></section>
    <section class="panel"><h2><span class="step-n">4</span>How did they do?</h2><p class="hint">Fill in what you know and leave the rest blank.</p>
      <div class="gridform mt-s"><div class="field"><label for="rs-pl">Place (1 = first)</label><input id="rs-pl" type="number" min="1" inputmode="numeric" data-input="form" data-form="result" data-key="placement" value="${f.placement}"></div>
      <div class="field"><label for="rs-fs">Out of how many?</label><input id="rs-fs" type="number" min="1" inputmode="numeric" data-input="form" data-form="result" data-key="field" value="${f.field}" aria-describedby="rs-fs-h"><span class="hint" id="rs-fs-h">Needed to compare results between events. If you do not know it, leave it blank: it is flagged, never guessed.</span></div>
      <div class="field"><label for="rs-sc">Score <span class="tag outline">optional</span></label><input id="rs-sc" type="number" inputmode="decimal" data-input="form" data-form="result" data-key="score" value="${f.score}"></div>
      <div class="field"><label for="rs-mx">Maximum score <span class="tag outline">optional</span></label><input id="rs-mx" type="number" inputmode="decimal" data-input="form" data-form="result" data-key="max" value="${f.max}"></div></div></section>
    <section class="panel"><h2><span class="step-n">5</span>More detail <span class="tag outline">optional</span></h2>
      <button type="button" class="btn sm" data-act="rs-more" aria-expanded="${!!f.more}">${icon(f.more ? "eyeOff" : "eye", 16)}<span>${f.more ? "Hide" : "Show"} team name, judges' scores, award and feedback</span></button>
      ${f.more ? h`<div class="gridform mt"><div class="field"><label for="rs-en">Team or entry name</label><input id="rs-en" type="text" data-input="form" data-form="result" data-key="entry" value="${f.entry}"></div>
        <div class="field"><label for="rs-aw">Award or recognition</label><input id="rs-aw" type="text" data-input="form" data-form="result" data-key="award" value="${f.award}"></div></div>
        ${ed?.rubric?.length ? h`<fieldset class="mt"><legend>Judges' scores for each part</legend><p class="hint">High scores suggest skills for a teacher to approve.</p><div class="stack-v mt-s" style="gap:8px">${ed.rubric.map((r) => h`<div class="rubric-row"><label for="rb-${r.key}">${r.label} <span class="small muted">(out of ${r.max}; suggests a skill at ${Math.round(r.threshold * 100)}%)</span></label><input id="rb-${r.key}" type="number" min="0" max="${r.max}" inputmode="decimal" data-input="rubric" data-key="${r.key}" value="${f.rubric[r.key] ?? ""}"></div>`)}</div></fieldset>` : ed ? h`<p class="hint mt">This event has no published rubric, so scores will not suggest skills.</p>` : ""}
        <div class="field mt"><label for="rs-fb">Judges' feedback</label><textarea id="rs-fb" data-input="form" data-form="result" data-key="feedback">${f.feedback}</textarea></div>` : ""}</section>` : ""}
    </div>
    ${sq ? h`<div class="actionbar"><span class="grow small muted" id="rs-msg" role="alert">${ed ? ed.name : "Choose a competition"} · ${plural(sel.size, "student")}${f.field === "" ? " · field size empty" : ""}</span>${btn("Save result", { act: "rs-save", kind: "primary", ic: "check", id: "rs-save" })}</div>` : ""}`;
}
const addWeek = (d: string) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + 7); return t.toISOString().slice(0, 10); };
void empty; void tag; void fmtDate;
