import type { Dataset, Edition, Student } from "../types";
import { Safe, esc, h, join, raw } from "../ui/h";
import { avatar, btn, domainChip, DOMAIN_ORDER, empty, eyebrow, levelPill, meter, notice, table, tag, TIER_LABEL } from "../ui/components";
import { icon } from "../ui/icons";
import { LEVEL_NAMES, FORMULA, earnedEvidence, readinessFor, type ReadinessLine, type ReadinessResult } from "../logic/readiness";
import { competitionRecommendations, type Recommendation } from "../logic/recommendations";
import { FLAG_LABEL, factsLine } from "../logic/flags";
import { INDEX_FORMULA, FLAG_TEXT } from "../logic/performance";
import { hasConsent, isActive, latest } from "../logic/consent";
import { can, currentSeasonId } from "../logic/access";
import { competitionOf, editionById, fullName, squadsOfStudent } from "../logic/summary";
import { currentEditions } from "../logic/flags";
import { fmtDate, fmtRange, relDays } from "../logic/dates";
import type { Ctx } from "./ctx";
import { hidden, plural, shown } from "./ctx";

export type Tab = "skills" | "readiness" | "next" | "history" | "goals" | "consent";
export const TABS: { id: Tab; label: string; icon: Parameters<typeof icon>[0] }[] = [
  { id: "skills", label: "Skills", icon: "layers" },
  { id: "readiness", label: "Readiness", icon: "gauge" },
  { id: "next", label: "Next steps", icon: "target" },
  { id: "history", label: "History", icon: "history" },
  { id: "goals", label: "Goals", icon: "trend" },
  { id: "consent", label: "Consent", icon: "shield" },
];
/** Which edition is open on the Readiness tab, per student (kept for this visit). */
export const chosenEdition: Record<string, string> = {};

const SOURCE_LABEL: Record<string, string> = { rubric: "Rubric at a competition", teacher: "Teacher verification", artefact: "Reviewed artefact", self: "Self-assessment" };
const pname = (c: Ctx, id?: string) => (id ? c.data.people.find((p) => p.id === id)?.name ?? "Unknown" : "");
const r1 = (n: number) => (Math.round(n * 100) / 100).toString();

function header(c: Ctx, s: Student): Safe {
  const d = c.data;
  const flags = d.flags.filter((f) => f.studentId === s.id && !f.resolvedOn);
  const sqs = squadsOfStudent(d, s.id);
  const media = hasConsent(d, s, "media");
  return h`<header class="page-head profile-head">
    ${avatar(shown(c, s), { lg: true, alias: hidden(c, s) })}
    <div class="grow"><p class="eyebrow">Student record</p>
      <h1>${shown(c, s)}</h1>
      <p class="muted">${s.nameAr && !hidden(c, s) ? raw(`<span lang="ar" dir="rtl">${esc(s.nameAr)}</span> · `) : ""}Year ${s.year}${hidden(c, s) ? "" : ` · House ${s.house} · School ID ${s.misId}`}${sqs.length ? " · " + sqs.map((q) => q.name).join(", ") : " · Not in a squad"}</p>
      <div class="row mt-s">${flags.map((f) => tag(FLAG_LABEL[f.kind], f.kind === "stretch" ? "accent" : "warn", f.kind === "stretch" ? "trend" : "flag"))}
        ${media ? tag("Media consent given", "ok", "camera") : tag("No media consent: shown under an alias in reports", "warn", "eyeOff")}${can(c.me, "subject_access_export") ? btn("Subject access export", { act: "sar-export", data: { id: s.id }, ic: "download", sm: true, id: "sar-btn" }) : ""}</div>
    </div></header>`;
}

function tabs(s: Student, active: Tab, c: Ctx): Safe {
  const proposed = c.data.awards.filter((a) => a.studentId === s.id && a.status === "proposed").length;
  return h`<nav class="tabs" aria-label="Student record sections">${TABS.map((t) => raw(`<a href="#student-${s.id}${t.id === "skills" ? "" : "-" + t.id}"${t.id === active ? ' aria-current="page"' : ""}>${icon(t.icon, 16).v}<span>${t.label}</span>${t.id === "skills" && proposed ? `<span class="count" title="${proposed} waiting for approval">${proposed}</span>` : ""}</a>`))}</nav>`;
}

// ------------------------------------------------------------------------------------------ skills
function skillsTab(c: Ctx, s: Student): Safe {
  const d = c.data;
  const ev = earnedEvidence(d.awards, s.id);
  const proposed = d.awards.filter((a) => a.studentId === s.id && a.status === "proposed");
  const skill = (code: string) => d.skills.find((k) => k.code === code)!;
  if (!ev.size && !proposed.length) return empty("No verified skills yet", "Skills appear here once a teacher records or approves them.");
  const by = new Map<string, [string, ReturnType<typeof earnedEvidence> extends Map<string, infer V> ? V : never][]>();
  for (const [code, e] of ev) { const dom = skill(code).domain; by.set(dom, [...(by.get(dom) ?? []), [code, e]]); }
  return h`
    ${proposed.length ? notice("warn", `${plural(proposed.length, "skill")} waiting for a teacher's approval`, h`<p>${proposed.map((a) => `${skill(a.skillCode).name} (${LEVEL_NAMES[a.level].toLowerCase()}, ${a.source === "self" ? "self-assessment" : a.source === "rubric" ? "rubric suggestion" : "suggested"})`).slice(0, 3).join("; ")}${proposed.length > 3 ? ` and ${proposed.length - 3} more` : ""}. These do not count towards readiness until approved.</p>`) : ""}
    <p class="muted mt-s">Skills earned with verified evidence: <strong>${ev.size}</strong> across ${by.size} subjects. Only verified, non-revoked awards count; the highest level wins.</p>
    ${DOMAIN_ORDER.filter((dom) => by.has(dom)).map((dom) => {
      const rows = by.get(dom)!.sort((a, b) => b[1].level - a[1].level || (a[0] < b[0] ? -1 : 1));
      return h`<section class="panel mt" aria-label="${dom}"><div class="panel-head">${domainChip(dom, { size: "lg" })}<span class="tag">${plural(rows.length, "skill")}</span></div>
        <ul class="list">${rows.map(([code, e]) => { const k = skill(code); return h`<li class="edge d-${dom}" style="flex-wrap:wrap">
          <div class="li-main" style="min-width:min(100%,260px)"><strong>${k.name}</strong><span class="li-sub">${k.strand} · ${code} · Parents see: “${k.parentEn}”</span>
            <span class="li-sub">${tag(SOURCE_LABEL[e.source], e.source === "self" ? "warn" : "accent")} Verified by ${pname(c, e.verifiedBy) || "a teacher"}, ${fmtDate(e.on)}${e.note ? ` · “${e.note}”` : ""}</span></div>
          ${levelPill(e.level)}</li>`; })}</ul></section>`;
    })}`;
}

// ------------------------------------------------------------------------------------------ readiness
function editionOptions(c: Ctx, s: Student): { targeted: Edition[]; other: Edition[] } {
  const d = c.data;
  const targeted = currentEditions(d, s.id, c.today).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  const ids = new Set(targeted.map((e) => e.id));
  const other = d.editions.filter((e) => e.startsOn >= c.today && !ids.has(e.id) && (e.yearMin == null || s.year >= e.yearMin) && (e.yearMax == null || s.year <= e.yearMax) && competitionOf(d, e).status === "active").sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  return { targeted, other };
}

function verdict(c: Ctx, res: ReadinessResult): Safe {
  const thr = Math.round(c.data.settings.readinessThreshold * 100);
  if (res.score === null) return notice("info", "Skill requirements for this competition have not been catalogued yet", "Readiness cannot be worked out until a programme admin adds them.");
  const core = res.coreGaps[0];
  if (res.ready) return notice("ok", `Ready: ${res.percent}% is at or above the ${thr}% threshold`, h`<p>Every essential skill is at the level the event asks for.</p>`);
  if (res.percent! >= thr && core) return notice("bad", `Not ready, whatever the score: an essential skill is below its level`, h`<p>The score of ${res.percent}% is above the ${thr}% threshold, but <b>${core.req.skill.name}</b> is an essential skill and ${core.earned ? `is at ${LEVEL_NAMES[core.earned].toLowerCase()}, not ${LEVEL_NAMES[core.req.level].toLowerCase()}` : "has not been shown yet"}. Essential means a student cannot be ready without it.</p>`);
  return notice("warn", `Not ready yet: ${res.percent}% is below the ${thr}% threshold`, core ? h`<p>An essential skill is also below its level: ${core.req.skill.name}.</p>` : h`<p>${plural(res.gaps.length, "skill")} to close. The gap list below shows which ones matter most.</p>`);
}

function traceTable(c: Ctx, res: ReadinessResult): Safe {
  const d = c.data;
  const rows = res.lines;
  const edLevel = (l: ReadinessLine) => l.req.inherited ? tag("From the competition", "outline") : tag("Changed for this event", "spark");
  return h`<div class="table-wrap"><table class="data stack"><caption class="sr-only">Why this score: each skill the event needs, the level it needs, and the evidence behind the level shown</caption>
    <thead><tr><th scope="col">Skill needed</th><th scope="col" class="num">Needed</th><th scope="col">Shown</th><th scope="col" class="num">Weight</th><th scope="col" class="num">Contribution</th><th scope="col">Evidence behind it</th></tr></thead>
    <tbody>${rows.map((l) => {
      const ev = l.evidence;
      return h`<tr class="edge-row d-${l.req.skill.domain}${l.isGap ? " gap-row" : ""}">
        <th scope="row" data-label="Skill needed"><strong>${l.req.skill.name}</strong><span class="muted small" style="display:block">${l.req.skill.code} · ${l.req.skill.domain}</span><span class="row mt-s" style="gap:6px">${l.req.core ? tag("Essential", "bad", "lock") : ""}${edLevel(l)}${l.isGap ? tag("Gap", "warn", "alert") : tag("Met", "ok", "check")}</span></th>
        <td class="num" data-label="Needed">${levelPill(l.req.level)}</td>
        <td data-label="Shown">${levelPill(l.earned, { word: l.earned ? undefined : "Not yet shown" })}</td>
        <td class="num" data-label="Weight">${r1(l.req.weight)}</td>
        <td class="num" data-label="Contribution"><span class="small muted">${r1(l.req.weight)} × min(${l.earned}/${l.req.level}, 1) =</span> <strong>${r1(l.contribution)}</strong></td>
        <td data-label="Evidence">${ev ? h`<span class="small"><strong>${SOURCE_LABEL[ev.source]}</strong> at level ${ev.level}, by ${pname(c, ev.verifiedBy) || "a teacher"}, ${fmtDate(ev.on)}.${ev.note ? ` “${ev.note}”` : ""}</span><span class="small faint" style="display:block">Award ${ev.awardId} · ${ev.confidence} confidence</span>` : h`<span class="small muted">No verified award for this skill yet.</span>`}</td></tr>`;
    })}</tbody>
    <tfoot><tr><th scope="row" colspan="3">Total</th><td class="num"><strong>${r1(res.totalWeight)}</strong></td><td class="num"><strong>${r1(rows.reduce((a, l) => a + l.contribution, 0))}</strong></td><td></td></tr></tfoot></table></div>`;
}

function readinessTab(c: Ctx, s: Student): Safe {
  const d = c.data;
  const { targeted, other } = editionOptions(c, s);
  const all = [...targeted, ...other];
  if (!all.length) return empty("No upcoming events to work out", "Readiness is worked out against the events a student can enter. None are open to this year group right now.");
  const results = new Map(all.map((e) => [e.id, readinessFor(d, s.id, e)]));
  let pick = chosenEdition[s.id];
  if (!pick || !results.has(pick)) pick = (targeted.find((e) => !results.get(e.id)!.ready) ?? targeted[0] ?? all[0]).id;
  const ed = editionById(d, pick);
  const res = results.get(pick)!;
  const thr = Math.round(d.settings.readinessThreshold * 100);
  const edChip = (e: Edition) => { const r = results.get(e.id)!; return raw(`<button type="button" class="chip plain" data-act="pick-edition" data-student="${s.id}" data-edition="${e.id}" aria-pressed="${e.id === pick}">${esc(e.name.replace(/^Gulf Robotics Challenge /, "GRC ").replace(/^National AI Innovation Award /, "AI Award ").replace(/^Inter-school /, ""))}<span class="tag ${r.score === null ? "" : r.ready ? "ok" : "warn"}" style="margin-inline-start:4px">${r.percent === null ? "n/a" : r.percent + "%"}${r.score !== null ? (r.ready ? " ready" : " not ready") : ""}</span></button>`); };
  const sum = res.lines.reduce((a, l) => a + l.contribution, 0);
  return h`
    <p class="muted">Readiness is worked out from approved skills only. It is a worked-out figure, not a result: every line below names the award behind it.</p>
    <fieldset class="mt"><legend>Choose an event</legend><div class="chips" role="group" aria-label="Events">${targeted.map(edChip)}</div>
      ${other.length ? h`<details class="mt-s"><summary class="small muted" style="cursor:pointer;min-height:44px;display:flex;align-items:center">Other events open to Year ${s.year} (${other.length})</summary><div class="chips mt-s">${other.map(edChip)}</div></details>` : ""}</fieldset>
    <section class="panel mt" aria-labelledby="rd-h"><div class="panel-head"><h2 id="rd-h">${ed.name}</h2><span class="muted small">${tag(TIER_LABEL[ed.tier], "outline")} ${fmtRange(ed.startsOn, ed.endsOn)} · ${relDays(ed.startsOn, c.today)}</span></div>
      <div class="trace-sum">
        <div><p class="eyebrow">Readiness</p>${meter(res.percent, thr, { big: true, short: !res.ready })}<p class="small muted mt-s">Threshold ${thr}% (the tick on the bar). ${res.percent !== null ? plural(res.lines.length - res.gaps.length, "requirement") + " met, " + res.gaps.length + " to go." : ""}</p></div>
        <div>${verdict(c, res)}</div></div>
    </section>
    ${res.score !== null ? h`
    <section class="mt" aria-labelledby="why-h"><div class="panel-head" style="margin-bottom:10px"><h2 id="why-h">Why this score</h2>${tag("Worked out", "outline", "gauge")}</div>
      <p class="small muted">Each skill the event needs, the level it needs, and the evidence behind the level shown. Only verified, non-revoked awards count.</p>
      <p class="formula mt-s"><strong>Formula:</strong> ${FORMULA}<br>= ${r1(sum)} / ${r1(res.totalWeight)} = ${(res.score * 100).toFixed(2)}%, rounded half up to <strong>${res.percent}%</strong></p>
      <div class="mt-s">${traceTable(c, res)}</div></section>
    <section class="mt" aria-labelledby="gap-h"><div class="panel-head" style="margin-bottom:10px"><h2 id="gap-h">Gap list</h2></div>
      ${res.gaps.length ? h`<ol class="list" style="list-style:none">${res.gaps.map((g, i) => { const gain = (g.req.weight - g.contribution) / res.totalWeight * 100; return h`<li class="edge d-${g.req.skill.domain}" style="flex-wrap:wrap"><span class="big-num" aria-hidden="true" style="min-width:1.4ch">${i + 1}</span><div class="li-main" style="min-width:min(100%,240px)"><strong>${g.req.skill.name}</strong><span class="li-sub">${g.earned ? `Shown at ${LEVEL_NAMES[g.earned].toLowerCase()}; needs ${LEVEL_NAMES[g.req.level].toLowerCase()}` : `Not shown yet; needs ${LEVEL_NAMES[g.req.level].toLowerCase()}`}. Short by ${plural(g.levelsShort, "level")}. Worth up to ${gain.toFixed(1)} points of the score.</span></div>${g.req.core ? tag("Essential", "bad", "lock") : tag("Weight " + r1(g.req.weight), "outline")}</li>`; })}</ol>` : notice("ok", "No gaps", "Ready on every requirement.")}
    </section>` : ""}`;
}

// ------------------------------------------------------------------------------------------ next steps
function recCard(c: Ctx, r: Recommendation, kind: "ok" | "warn" | "bad"): Safe {
  return h`<article class="panel rec"><div class="row between"><h3>${r.edition.name}</h3>${tag(TIER_LABEL[r.edition.tier], "outline")}</div>
    <p class="small muted">${fmtRange(r.edition.startsOn, r.edition.endsOn)} · ${relDays(r.edition.startsOn, c.today)} · ${r.competitionName}</p>
    <p>${r.reasonEn}</p>
    <ul class="list flush" style="gap:0">${r.checks.map((k) => h`<li style="padding-block:6px"><div class="check ${k.passed ? "ok" : "no"}">${icon(k.passed ? "circleCheck" : "circleX", 18)}<span><span class="sr-only">${k.passed ? "Passed: " : "Not passed: "}</span>${k.en.charAt(0).toUpperCase() + k.en.slice(1)}</span></div></li>`)}</ul>
    <div class="row">${meter(r.readiness.percent, Math.round(c.data.settings.readinessThreshold * 100), { short: kind !== "ok" })}${tag("Worked out by the platform's rules", "outline", "gauge")}</div></article>`;
}
function nextTab(c: Ctx, s: Student): Safe {
  const rec = competitionRecommendations(c.data, s, c.today);
  const section = (title: string, hint: string, list: Recommendation[], kind: "ok" | "warn" | "bad", open = true) =>
    list.length ? h`<details class="mt"${open ? " open" : ""}><summary style="min-height:44px;display:flex;align-items:center;gap:10px;cursor:pointer"><h2 style="display:inline">${title}</h2><span class="tag">${list.length}</span></summary><p class="small muted mt-s">${hint}</p><div class="mt-s">${list.map((r) => recCard(c, r, kind))}</div></details>` : "";
  if (!rec.recommended.length && !rec.almost.length && !rec.notRecommended.length) return empty("No suggestions yet", "Suggestions appear when there are upcoming competitions this student can enter.");
  return h`<p class="muted">Suggestions are worked out by rules, with the reason in one sentence and the checks behind it. Nobody is told they cannot enter: this is a prompt for a conversation.</p>
    ${section("Recommended", "Every check passes: eligible, ready, registration open, within budget and no exam clash.", rec.recommended, "ok")}
    ${section("Almost ready", "Only readiness is holding this back, and it is within 15 points of the threshold.", rec.almost, "warn")}
    ${section("Not recommended", "At least one check does not pass. The checks say which.", rec.notRecommended, "bad", !rec.recommended.length && !rec.almost.length)}`;
}

// ------------------------------------------------------------------------------------------ history
function historyTab(c: Ctx, s: Student): Safe {
  const d = c.data;
  const results = d.results.filter((r) => r.studentIds.includes(s.id)).sort((a, b) => (editionById(d, a.editionId).startsOn < editionById(d, b.editionId).startsOn ? 1 : -1));
  const sessDate = new Map(d.sessions.map((x) => [x.id, x]));
  const att = d.attendance.filter((a) => a.studentId === s.id).map((a) => ({ ...a, s: sessDate.get(a.sessionId)! })).filter((a) => a.s).sort((a, b) => (a.s.date < b.s.date ? 1 : -1));
  const counted = att.filter((a) => a.status !== "excused");
  const present = counted.filter((a) => a.status === "present" || a.status === "late").length;
  const last = att.slice(0, 12);
  const statusIcon = { present: "check", late: "clock", absent: "x", excused: "info" } as const;
  const statusWord = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" } as const;
  return h`
    <section class="panel"><div class="panel-head"><h2>Competition history</h2>${tag("Recorded", "outline", "fileCheck")}</div>
      ${results.length ? table({
        caption: "Competition history",
        head: [{ label: "Event" }, { label: "Date" }, { label: "Entry" }, { label: "Place", num: true }, { label: "Index", num: true }, { label: "Award" }],
        rows: results.map((r) => { const e = editionById(d, r.editionId); return [
          h`${e.name} ${tag(TIER_LABEL[e.tier], "outline")}`, fmtDate(e.startsOn), r.entryName,
          r.placement ? (r.fieldSize ? `${r.placement} of ${r.fieldSize}` : h`${r.placement} ${tag("Field size not recorded", "warn", "flag")}`) : "Not recorded",
          r.index !== null ? r.index.toFixed(1) : h`<span class="small muted">${r.flags.length ? "Left out" : "n/a"}</span>`,
          h`${r.awardTitle ?? "—"}${!r.releasedOn ? h` ${tag("Not released yet", "outline", "hourglass")}` : ""}`]; }),
      }) : empty("No competition results yet", "Results appear here once a teacher records them after an event.")}
      ${results.some((r) => r.flags.length) ? h`<div class="mt">${notice("warn", "One result is left out of the performance index", `${FLAG_TEXT[results.find((r) => r.flags.length)!.flags[0]]} Nothing is guessed.`)}</div>` : ""}
      <p class="small muted mt-s">Performance index: ${INDEX_FORMULA}, where P is the place, F the field size and T the weight for the level of event.</p>
    </section>
    <section class="panel mt"><div class="panel-head"><h2>Attendance</h2></div>
      ${counted.length ? h`<p><span class="big-num">${Math.round((present / counted.length) * 100)}%</span> <span class="muted">of ${counted.length} counted sessions (${present} present or late; excused sessions are not counted${att.length - counted.length ? `, ${att.length - counted.length} excused` : ""}).</span></p>
        <div class="att-grid mt" role="list" aria-label="Last ${last.length} sessions">${last.map((a) => h`<div class="att-cell ${a.status}" role="listitem"><span class="faint">${fmtDate(a.s.date).replace(/ 20\d\d$/, "")}</span><b>${icon(statusIcon[a.status], 13)}${statusWord[a.status]}</b></div>`)}</div>` : empty("No sessions recorded", "Attendance appears here once a coach takes a register.")}
    </section>`;
}

// ------------------------------------------------------------------------------------------ goals
function goalsTab(c: Ctx, s: Student): Safe {
  const d = c.data;
  const goals = d.goals.filter((g) => g.studentId === s.id);
  const ev = earnedEvidence(d.awards, s.id);
  const canAdd = c.me.role === "teacher" || c.me.role === "admin";
  const add = canAdd ? h`<div class="row mb">${btn("Add a goal", { act: "goal-add", data: { student: s.id }, ic: "target", kind: "primary", sm: true, id: "goal-add" })}</div>` : "";
  if (!goals.length) return h`${add}${empty("No goals set yet", "A goal is a skill and a level to aim for by a date. Coaches set them with the student.")}`;
  return h`${add}<ul class="list mt-s">${goals.map((g) => { const k = d.skills.find((x) => x.code === g.skillCode)!; const now = ev.get(g.skillCode)?.level ?? 0; return h`<li class="edge d-${k.domain}" style="flex-wrap:wrap"><div class="li-main" style="min-width:min(100%,240px)"><strong>${k.name}</strong><span class="li-sub">${domainChip(k.domain, { size: "sm" })} Set by ${pname(c, g.setBy)} · aim for ${LEVEL_NAMES[g.targetLevel].toLowerCase()} by ${fmtDate(g.targetDate)}</span></div><div>${levelPill(now, { word: now ? undefined : "Not yet shown" })}<span class="small muted" style="display:block">now, aiming for ${LEVEL_NAMES[g.targetLevel]}</span></div>${tag(g.status === "open" ? "In progress" : g.status === "achieved" ? "Achieved" : "Dropped", g.status === "achieved" ? "ok" : "")}${canAdd && g.status === "open" ? btn("Mark achieved", { act: "goal-done", data: { id: g.id }, sm: true, ic: "check" }) : ""}</li>`; })}</ul>`;
}

// ------------------------------------------------------------------------------------------ consent
function consentTab(c: Ctx, s: Student): Safe {
  const d = c.data;
  const purposes: { p: "media" | "communications" | "data_processing"; label: string; note: string }[] = [
    { p: "media", label: "Photos and video", note: "Without this, the student's name is replaced by an alias in every generated report and file." },
    { p: "communications", label: "Programme messages", note: "Taken as given until a guardian declines or withdraws. A withdrawal blocks the next scheduled send." },
    { p: "data_processing", label: "Recording skills and results", note: "Assumed from age 13 under the enrolment contract; recorded for younger students." },
  ];
  const hist = d.consents.filter((x) => x.studentId === s.id).sort((a, b) => (a.decidedOn < b.decidedOn ? 1 : -1));
  const reqs = d.consentRequests.filter((r) => r.studentId === s.id);
  return h`<div class="grid-cards">${purposes.map((p) => { const ok = hasConsent(d, s, p.p); const l = latest(d, s.id, p.p); return h`<section class="panel"><div class="row between"><h3>${p.label}</h3>${ok ? tag("Given", "ok", "circleCheck") : tag(l?.withdrawnOn ? "Withdrawn" : "Not given", "warn", "circleX")}</div>
      <p class="small muted mt-s">${p.note}</p>${l ? h`<p class="small mt-s">${l.withdrawnOn ? `Withdrawn ${l.withdrawnOn.slice(0, 10).split("-").reverse().join("/")}` : `Recorded ${fmtDate(l.decidedOn.slice(0, 10))}`} · ${l.method.replace("_", " ")}</p>` : h`<p class="small muted mt-s">No record. The default applies.</p>`}</section>`; })}</div>
    <section class="panel mt"><div class="panel-head"><h2>Event consents</h2></div>
      ${reqs.length ? h`<ul class="list">${reqs.map((r) => h`<li><div class="li-main"><strong>Travel to ${editionById(d, r.editionId).name}</strong><span class="li-sub">Asked ${fmtDate(r.askedOn)} of ${d.guardians.find((g) => g.id === r.guardianId)?.name}</span></div>${r.status === "open" ? tag("Waiting for a reply", "warn", "hourglass") : r.status === "granted" ? tag("Given", "ok", "circleCheck") : tag("Declined", "bad", "circleX")}</li>`)}</ul>` : h`<p class="muted">No event consents have been asked for.</p>`}</section>
    <section class="panel mt"><div class="panel-head"><h2>Consent history</h2></div>
      ${hist.length ? table({ caption: "Consent history", head: [{ label: "Purpose" }, { label: "Decision" }, { label: "Recorded" }, { label: "How" }], rows: hist.map((x) => [x.purpose.replace("_", " "), x.withdrawnOn ? `Given, then withdrawn ${fmtDate(x.withdrawnOn.slice(0, 10))}` : x.decision === "granted" ? "Given" : "Declined", fmtDate(x.decidedOn.slice(0, 10)), x.method.replace("_", " ")]) }) : h`<p class="muted">No consent records.</p>`}</section>`;
}

export function studentView(c: Ctx, studentId: string, tab: Tab): Safe {
  const s = c.data.students.find((x) => x.id === studentId)!;
  const body = { skills: skillsTab, readiness: readinessTab, next: nextTab, history: historyTab, goals: goalsTab, consent: consentTab }[tab](c, s);
  return h`${header(c, s)}<div class="mt">${tabs(s, tab, c)}</div><div class="mt">${body}</div>`;
}
void join; void FLAG_LABEL; void factsLine; void isActive; void currentSeasonId;
