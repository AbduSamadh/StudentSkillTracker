import type { Ctx } from "./ctx";
import { Safe, esc, h, raw } from "../ui/h";
import { btn, domainChip, DOMAIN_ORDER, empty, eyebrow, hl, kpi, levelPill, meter, notice, table, tag } from "../ui/components";
import { icon, type IconName } from "../ui/icons";
import { fmtDateTime } from "../logic/dates";
import { SCENARIOS, PHASE_NAME } from "../scenarios";
import { childrenOf } from "../logic/access";
import { earnedEvidence } from "../logic/readiness";
import { competitionOf, editionById, squadsOfStudent } from "../logic/summary";
import { t } from "../ui/i18n";
import { fmtDate, fmtDateAr } from "../logic/dates";
import { displayName } from "./ctx";
import { Namer } from "../logic/consent";

// ------------------------------------------------------------------------------------------ placeholders for later builds
const PLACE: Record<string, { title: string; blurb: string; icon: IconName; phase: number; scenarios: string[] }> = {
  attendance: { title: "Take attendance", blurb: "Choose the squad, tap anyone who was late or absent, save. It works with no signal and syncs later.", icon: "clipboard", phase: 2, scenarios: ["T2"] },
  "record-skills": { title: "Record skills", blurb: "Pick a skill by everyday words, choose how well, tap the students who showed it.", icon: "penLine", phase: 2, scenarios: ["T3"] },
  "approve-skills": { title: "Approve skills", blurb: "Rubric suggestions and self-assessments wait here until a teacher approves them.", icon: "badgeCheck", phase: 2, scenarios: ["T4"] },
  results: { title: "Competition results", blurb: "Enter placements, field size and judges' scores. High scores suggest skills for approval.", icon: "medal", phase: 2, scenarios: ["T5"] },
  squads: { title: "Squads", blurb: "Each squad's students, readiness for its events, the shared gap list and the suggested focus for the next session.", icon: "squad", phase: 2, scenarios: ["T6"] },
  flags: { title: "Students to check on", blurb: "Plateau, stretch and attendance flags, each with the rule and the facts behind it.", icon: "flag", phase: 2, scenarios: ["T8"] },
  competitions: { title: "Competitions", blurb: "Dates, requirements, clashes and the students who can enter.", icon: "trophy", phase: 2, scenarios: ["T11", "A4"] },
  skills: { title: "Skills list", blurb: "All 165 skills the programme tracks, by subject, with what parents see for each.", icon: "book", phase: 2, scenarios: [] },
  notes: { title: "Progress notes", blurb: "Notes written from the data for this half-term. Edit, approve or leave out.", icon: "pen", phase: 2, scenarios: ["T9"] },
  messages: { title: "Parent messages", blurb: "Write, preview, release and read the delivery log.", icon: "message", phase: 3, scenarios: ["T10", "A1"] },
  templates: { title: "Message templates", blurb: "Versioned wording in English and Arabic, approved before use.", icon: "file", phase: 3, scenarios: ["A2"] },
  emergency: { title: "Emergency message", blurb: "Whole-school or by squad, in English and Arabic. It skips quiet hours and the weekly cap, and nothing else.", icon: "siren", phase: 3, scenarios: ["L3"] },
  reports: { title: "Reports", blurb: "Nine reports, each as a view, a PDF, a CSV and a standalone HTML file.", icon: "chart", phase: 4, scenarios: ["L4"] },
  equipment: { title: "Equipment", blurb: "Kit register, loans for events, returns, reorder and service flags.", icon: "package", phase: 4, scenarios: ["A5"] },
  budget: { title: "Budget", blurb: "Lines by season and event, waiting for the leader's decision.", icon: "wallet", phase: 4, scenarios: ["A6", "L2"] },
  imports: { title: "Import students", blurb: "Bring in the school's student list, matched on school ID, never on name.", icon: "upload", phase: 4, scenarios: ["A3"] },
  users: { title: "Users and roles", blurb: "Who can sign in and what each role may do.", icon: "userCog", phase: 4, scenarios: ["A7"] },
  "school-setup": { title: "School settings", blurb: "Readiness threshold, plateau window, quiet hours, weekly cap and the suppression minimums.", icon: "settings", phase: 4, scenarios: ["A7"] },
  inbox: { title: "Messages", blurb: "Messages from the school about your children.", icon: "inbox", phase: 3, scenarios: ["P4"] },
  preferences: { title: "Contact preferences", blurb: "Channel, language, and which messages you receive.", icon: "sliders", phase: 3, scenarios: ["P5"] },
  squad: { title: "Squad", blurb: "Students, readiness for each event, shared gap list and suggested session focus.", icon: "squad", phase: 2, scenarios: ["T6"] },
};

export function placeholder(c: Ctx, route: string): Safe {
  const p = PLACE[route] ?? { title: "This screen", blurb: "It is not part of the model.", icon: "info" as IconName, phase: 2, scenarios: [] };
  const ar = c.lang === "ar" && (c.me.role === "parent" || c.me.role === "student");
  if (ar) return h`<header class="page-head">${eyebrow("بوابة أولياء الأمور")}<h1>${hl(p.title === "Messages" ? "الرسائل" : "تفضيلات التواصل")}</h1></header>
    ${empty("هذه الصفحة قيد الإعداد", "ستظهر هنا في الإصدار القادم من النموذج. يمكنكم العودة إلى الصفحة الرئيسية في الوقت الحالي.", h`<a class="btn" href="#${c.me.alsoParent ? "family" : "home"}">${icon("arrowRight", 16)}<span>الصفحة الرئيسية</span></a>`)}`;
  return h`<header class="page-head">${eyebrow(PHASE_NAME[p.phase] ? "Coming in a later build" : "")}<h1>${p.title}</h1><p>${p.blurb}</p></header>
    ${empty("This screen is not built yet", `It is part of the ${PHASE_NAME[p.phase]}. ${p.scenarios.length ? `It will carry scenario ${p.scenarios.join(" and ")}.` : ""} The people, data and rules behind it are already in the model.`, h`<a class="btn" href="#home">${icon("arrowLeft", 16)}<span>Back to home</span></a>`)}`;
}

// ------------------------------------------------------------------------------------------ activity log
export const logFilters = { q: "", who: "" };
export function activityRows(c: Ctx): Safe {
  const f = logFilters;
  const nm = new Namer(c.data);
  const red = (t: string) => (c.me.role === "leader" ? nm.redact(t) : t);
  const q = f.q.trim().toLowerCase();
  const rows = [...c.state.activity].reverse().filter((a) => (!f.who || a.actorId === f.who) && (!q || `${a.action} ${red(a.subject)} ${red(a.detail ?? "")} ${a.actorName}`.toLowerCase().includes(q)));
  if (!rows.length) return empty("No entries match", "Try another word, or choose everyone.");
  return h`<p class="small muted" role="status" aria-live="polite">Showing ${Math.min(rows.length, 80)} of ${rows.length} entries, newest first.</p>${table({ caption: "Activity log", head: [{ label: "When" }, { label: "Who" }, { label: "What" }, { label: "About" }], rows: rows.slice(0, 80).map((a) => [fmtDateTime(a.at), a.actorName, a.action, h`${red(a.subject)}${a.detail ? h`<span class="muted small" style="display:block">${red(a.detail)}</span>` : ""}`]) })}`;
}
export function activityView(c: Ctx): Safe {
  const people = c.data.people.filter((p) => p.role !== "parent" && p.role !== "student" || true);
  const actors = [...new Map(c.state.activity.map((a) => [a.actorId, a.actorName])).entries()];
  void people;
  return h`<header class="page-head">${eyebrow("School setup")}<h1>${hl("Activity")} log</h1><p>Every change, and every time a student's record is opened, with who did it and when. ${c.me.role === "admin" ? "You see your own actions and those of the teachers you work with." : "You see everyone's."}</p></header>
    <section class="panel"><form class="filters" onsubmit="return false"><div class="field wide"><label for="log-q">Search</label><input id="log-q" type="search" data-input="log" data-key="q" value="${esc(logFilters.q)}" placeholder="e.g. Hamda, released, viewed" autocomplete="off"></div>
      <div class="field"><label for="log-who">Who</label><select id="log-who" data-input="log" data-key="who"><option value="">Everyone</option>${actors.map(([id, n]) => `<option value="${id}"${logFilters.who === id ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></div></form></section>
    <div class="mt" id="log-rows">${activityRows(c)}</div>`;
}

// ------------------------------------------------------------------------------------------ parent child page
export function childView(c: Ctx, id: string): Safe {
  const d = c.data, lang = c.lang, ar = lang === "ar";
  const s = childrenOf(d, c.me).find((x) => x.id === id);
  if (!s) return empty(ar ? "لم يتم العثور على الطالب" : "Child not found", ar ? "هذا السجل غير مرتبط بحسابكم." : "This record is not linked to your account.");
  const ev = [...earnedEvidence(d.awards, s.id).entries()];
  const skill = (code: string) => d.skills.find((k) => k.code === code)!;
  const by = new Map<string, typeof ev>();
  for (const e of ev) { const k = skill(e[0]); by.set(k.domain, [...(by.get(k.domain) ?? []), e]); }
  const fd = (x: string) => (ar ? fmtDateAr(x) : fmtDate(x));
  const events = squadsOfStudent(d, s.id).flatMap((q) => d.targets.filter((tg) => tg.squadId === q.id).map((tg) => editionById(d, tg.editionId))).filter((e) => e.endsOn >= c.today);
  const results = d.results.filter((r) => r.studentIds.includes(s.id) && r.releasedOn);
  return h`<section class="hero"><p class="eyebrow">${t(lang, "portal.title")}</p><h1>${ar ? hl(displayName(s, lang)) : hl(displayName(s, lang))}</h1><p>${t(lang, "portal.skillsHint")} ${t(lang, "portal.skillsCount", { n: ev.length })}</p></section>
    <div class="cols even"><section class="panel"><div class="panel-head"><h2>${t(lang, "portal.upcoming")}</h2></div>${events.length ? h`<ul class="list">${[...new Map(events.map((e) => [e.id, e])).values()].sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1)).map((e) => h`<li class="edge d-${competitionOf(d, e).discipline}"><div class="li-main"><strong>${ar ? competitionOf(d, e).nameAr : e.name}</strong><span class="li-sub">${fd(e.startsOn)} · ${e.venue}</span></div></li>`)}</ul>` : h`<p class="muted">${t(lang, "portal.noUpcoming")}</p>`}</section>
    <section class="panel"><div class="panel-head"><h2>${t(lang, "portal.results")}</h2></div>${results.length ? h`<ul class="list">${results.map((r) => { const e = editionById(d, r.editionId); return h`<li><div class="li-main"><strong>${ar ? competitionOf(d, e).nameAr : e.name}</strong><span class="li-sub">${fd(e.startsOn)}${r.awardTitle ? ` · ${r.awardTitle}` : ""}</span></div><span class="tag">${r.placement && r.fieldSize ? t(lang, "common.placement", { p: r.placement, f: r.fieldSize }) : t(lang, "common.fieldMissing")}</span></li>`; })}</ul>` : h`<p class="muted">${t(lang, "portal.noResults")}</p>`}</section></div>
    ${ev.length ? [...by.entries()].map(([dom, list]) => h`<section class="panel mt"><div class="panel-head"><h3>${domainChip(dom as never, { ar })}</h3></div><ul class="list">${list.sort((a, b) => b[1].level - a[1].level).map(([code, e]) => h`<li class="edge d-${dom}"><div class="li-main"><strong>${ar ? skill(code).parentAr : skill(code).parentEn}</strong><span class="li-sub">${fd(e.on)}</span></div>${levelPill(e.level, { ar, word: t(lang, `levelWords.${e.level}` as never) })}</li>`)}</ul></section>`) : empty(t(lang, "portal.noSkills"), t(lang, "portal.skillsHint"))}`;
}

// ------------------------------------------------------------------------------------------ design system page
export function designSystem(c: Ctx): Safe {
  const cols: [string, string][] = [["--bg", "Page"], ["--surface", "Surface"], ["--surface-2", "Surface 2"], ["--line", "Line"], ["--text", "Text"], ["--text-2", "Text 2"], ["--accent", "Accent (actions)"], ["--accent-soft", "Accent soft"], ["--spark", "Spark (decor only)"], ["--spark-soft", "Spark soft"], ["--ok", "OK"], ["--warn", "Warn"], ["--bad", "Bad"]];
  const sw = (v: string, n: string) => h`<div class="sw"><i style="background:var(${v})"></i><span><strong>${n}</strong><br>${v}</span></div>`;
  return h`<header class="page-head">${eyebrow("Design system")}<h1>Spark: tokens and ${hl("components")}</h1><p>A hidden page for the people building this model. Everything the screens use is on it. Use the host theme to see the dark values.</p></header>
  <section class="panel"><h2>Colour</h2><div class="swatches mt-s">${cols.map(([v, n]) => sw(v, n))}</div>
    <h3 class="mt">One colour per skill domain (never shown without its name)</h3><div class="row mt-s">${DOMAIN_ORDER.map((dm) => domainChip(dm))}</div>
    <h3 class="mt">Levels, four steps of one hue</h3><div class="row mt-s">${[0, 1, 2, 3, 4].map((l) => levelPill(l))}</div></section>
  <section class="panel mt"><h2>Type</h2><p class="eyebrow mt-s">Eyebrow in the accent font</p><h1>Display heading, Unbounded</h1><h2>Section heading</h2><p>Body text in Lexend. Plain words, 16 px, tabular figures: <span class="tnum">0123456789</span>.</p><p lang="ar" dir="rtl" class="mt-s">نص عربي بخط Noto Kufi Arabic، ويُعرض من اليمين إلى اليسار.</p></section>
  <section class="panel mt"><h2>Buttons, chips and tags</h2><div class="row mt-s">${btn("Primary action", { kind: "primary", ic: "check" })}${btn("Secondary", { ic: "download" })}${btn("Danger", { kind: "danger", ic: "x" })}${btn("Ghost", { kind: "ghost", ic: "eye" })}${btn("Disabled", { disabled: true, ic: "lock" })}</div>
    <div class="chips mt-s"><button class="chip plain" aria-pressed="true" type="button">Selected chip</button><button class="chip plain" aria-pressed="false" type="button">Chip</button>${DOMAIN_ORDER.slice(0, 3).map((dm) => h`<button class="chip" type="button">${domainChip(dm)}</button>`)}</div>
    <div class="row mt-s">${tag("Ready", "ok", "circleCheck")}${tag("Waiting", "warn", "hourglass")}${tag("Blocked", "bad", "ban")}${tag("Worked out", "accent", "gauge")}${tag("Counts", "spark")}${tag("Outline", "outline")}<span class="count">12</span></div></section>
  <section class="panel mt"><h2>Readiness meter and level pill</h2><div class="stack-v mt-s">${meter(100)}${meter(76, 80, { short: true })}${meter(89, 80, { big: true, short: true })}${meter(null)}</div></section>
  <h2 class="mt-l">KPI tiles</h2><div class="kpis mt-s">${kpi({ icon: "users", label: "Students taking part", value: "29%", base: "46 of 160 students on roll", caption: "A sentence on what this number means.", tone: 1 })}${kpi({ icon: "wallet", label: "Spending", value: "AED 14,240", base: "of AED 60,000 season envelope", caption: "Two budget lines are waiting for your decision.", tone: 3 })}${kpi({ icon: "flag", label: "Students to check on", value: "Withheld", base: "Fewer than 5 students", caption: "The reason a number is held back is always on the tile.", tone: 5, withheld: true })}</div>
  <section class="panel mt"><h2>Notices</h2><div class="stack-v mt-s">${notice("ok", "Saved", "Everything is saved on this device.")}${notice("info", "Worked out, not recorded", "This figure comes from the rules.")}${notice("warn", "Held until 07:00", "Quiet hours. It will go at 07:00.")}${notice("bad", "Blocked: consent withdrawn", "A guardian withdrew consent after this was scheduled.")}</div></section>
  <h2 class="mt-l">Table, stacked on phones</h2><div class="mt-s">${table({ caption: "Example", head: [{ label: "Student" }, { label: "Readiness", num: true }, { label: "Gaps" }], rows: [["Hamda Al Falasi", "89%", "1"], ["Noor Haddad", "76%", "2"]] })}</div>
  <section class="panel mt"><h2>Dialog, toast, empty state</h2><div class="row mt-s">${btn("Open a side sheet", { act: "ds-sheet", ic: "arrowRight" })}${btn("Show a toast", { act: "ds-toast", ic: "check" })}</div>
    <div class="mt">${empty("Nothing here yet", "Designed empty states say what belongs here and what to do next.", btn("Next step", { kind: "primary", ic: "arrowRight" }))}</div></section>
  <section class="hero mt"><p class="eyebrow">Hero panel</p><h1>Two flat shapes, nothing else</h1><p>A spark-tinted circle top right, an accent ring lower down. Heroes appear on each role's home only.</p></section>`;
}
void SCENARIOS;
