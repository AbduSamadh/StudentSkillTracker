/** The nine reports (SPEC section 7). Every figure goes through suppression, every student name through the Namer. */
import type { Award, Dataset, Domain, Person, State, Student } from "../types";
import type { Cell, RChart, RSection, RTable, Report } from "./model";
import * as sup from "../logic/suppression";
import { Namer } from "../logic/consent";
import { FORMULA, LEVEL_NAMES, LEVEL_NAMES_AR, earnedEvidence, readinessFor } from "../logic/readiness";
import { competitionRecommendations, squadReadiness } from "../logic/recommendations";
import { FLAG_LABEL, factsLine, type FlagFinding, currentEditions } from "../logic/flags";
import { INDEX_FORMULA, FLAG_TEXT } from "../logic/performance";
import { addDays, daysBetween, fmtDate, fmtDateAr, fmtDateTime, halfTerm, monthKey } from "../logic/dates";
import { hasMediaConsent } from "../logic/consent";
import { audience } from "../logic/writes";
import { CHANNEL_LABEL } from "../logic/messaging";
import { participantsOf, squadsOfStudent, competitionOf, editionById } from "../logic/summary";
import { DOMAIN_LABEL, DOMAIN_LABEL_AR, DOMAIN_ORDER, TIER_LABEL, TIER_LABEL_AR } from "../ui/components";

export interface Params { squadId?: string; studentId?: string; lang?: "en" | "ar"; seasonId?: string; messageId?: string; from?: string; to?: string }
export interface ReportDef { id: string; no: number; title: string; blurb: string; audience: string[]; who: ("teacher" | "admin" | "leader")[]; params: ("squad" | "student" | "lang" | "season" | "message" | "range")[] }
export const REPORTS: ReportDef[] = [
  { id: "student-profile", no: 1, title: "Student profile", blurb: "Skills by domain with evidence and verifier, readiness with the formula and gap list, competition history, attendance, goals and next steps. English or Arabic.", audience: ["Parent", "Student", "Coach"], who: ["teacher", "admin", "leader"], params: ["student", "lang"] },
  { id: "squad-readiness", no: 2, title: "Squad readiness", blurb: "For each event the squad is entered for: ready n of m, who is missing what, the shared gap list ranked by how many it would make ready, and what to practise next.", audience: ["Coach"], who: ["teacher", "admin", "leader"], params: ["squad"] },
  { id: "season-review", no: 3, title: "Season review", blurb: "Participation, results and medals, skills growth by month and domain, level moves, spend against budget, year-on-year, and highlights written from the data.", audience: ["School leader"], who: ["leader"], params: ["season"] },
  { id: "cohort-coverage", no: 4, title: "Cohort coverage", blurb: "Participation by year group, gender and domain as counts and shares of the roll, with small numbers withheld, where participation is absent, and the trend on last season.", audience: ["School leader", "Programme admin"], who: ["admin", "leader"], params: ["season"] },
  { id: "inspection-evidence", no: 5, title: "Inspection evidence", blurb: "Verified evidence mapped to inspection strands: counts, students, domains, anonymised notes and the competitions behind them, with a method note.", audience: ["School leader"], who: ["leader"], params: [] },
  { id: "plateau-stretch", no: 6, title: "Plateau and stretch", blurb: "Every open flag with its rule, the facts and a suggested action, and the flags resolved this term and by whom.", audience: ["Coach", "Programme admin"], who: ["teacher", "admin", "leader"], params: [] },
  { id: "kit-utilisation", no: 7, title: "Kit utilisation", blurb: "How much each asset and category is used, idle assets, loans and damage by event, what to reorder or service, and manifests for upcoming events.", audience: ["Programme admin"], who: ["admin", "leader"], params: [] },
  { id: "delivery-log", no: 8, title: "Delivery log", blurb: "For one message: every family, the channel planned and used, status, when it was sent and opened, and any error.", audience: ["Programme admin", "School leader"], who: ["admin", "leader"], params: ["message"] },
  { id: "attendance-register", no: 9, title: "Attendance register", blurb: "For a squad and a date range: sessions across, students down, present, late, absent or excused, with rates.", audience: ["Coach"], who: ["teacher", "admin", "leader"], params: ["squad", "range"] },
];
export const reportDef = (id: string) => REPORTS.find((r) => r.id === id)!;

interface Ctx { s: State; d: Dataset; actor: Person; today: string; now: string; nm: Namer; W: sup.Withheld; lim: sup.Limits }
const cellOf = (c: Ctx, f: sup.Figure): Cell => { c.W.figure(f); return f.withheld ? { withheld: f.reason ?? "" } : sup.display(f); };
const countCell = (c: Ctx, n: number, label: string, rule = true): Cell => cellOf(c, sup.count(n, c.lim, { label, applyCellRule: rule }));
const pctCell = (c: Ctx, num: number, den: number, label: string, dl = "students on roll"): Cell => cellOf(c, sup.percent(num, den, c.lim, { label, denominatorLabel: dl }));
const medal = (p: number | null) => (p === 1 ? "Gold" : p === 2 ? "Silver" : p === 3 ? "Bronze" : "");
const uniq = <T,>(a: T[]) => [...new Set(a)];
const cur = (d: Dataset) => d.seasons[d.seasons.length - 1];
const NOTE_PSEUDO = "Students without media consent appear under a stable alias such as “Student 7F3A”, in this report and in every file made from it.";

export function build(s: State, actor: Person, id: string, p: Params, now: string, today: string): Report {
  const d = s.data;
  const nm = new Namer(d);
  const ctx: Ctx = { s, d, actor, today, now, nm, W: new sup.Withheld(), lim: sup.limits({ minBasePercent: d.settings.minBasePercent, minCell: d.settings.minCell }) };
  const def = reportDef(id);
  const out = ({ "student-profile": studentProfile, "squad-readiness": squadReport, "season-review": seasonReview, "cohort-coverage": cohort, "inspection-evidence": inspection, "plateau-stretch": plateau, "kit-utilisation": kit, "delivery-log": deliveryReport, "attendance-register": register } as Record<string, (c: Ctx, p: Params) => { params: [string, string][]; sections: RSection[]; lang?: "en" | "ar" }>)[id](ctx, p);
  const keySection: RSection = { heading: "Measured and worked out", paras: ["Recorded: from a result that was entered or a skill a teacher has confirmed.", "Worked out: calculated by the platform's rules from confirmed evidence. It is never a result in itself and is always labelled."] };
  return { id, no: def.no, title: def.title, lang: out.lang ?? "en", audience: def.audience.join(", "), params: out.params, school: d.school.name, generatedBy: actor.name, generatedAt: now, asOf: `${fmtDate(today)} (demo date)`, sections: [...out.sections, keySection], withheld: ctx.W.items, pseudonymised: nm.pseudonymised() || out.sections.some((x) => JSON.stringify(x).includes("(no media consent)")) };
}

// =============================================================================== 1 student profile
function studentProfile(c: Ctx, p: Params) {
  const { d, nm } = c;
  const lang = p.lang ?? "en", ar = lang === "ar";
  const st = d.students.find((x) => x.id === p.studentId)!;
  const hidden = !hasMediaConsent(d, st);
  const L = ar
    ? { skills: "المهارات حسب المجال", skill: "المهارة", level: "المستوى", label: "ما يراه ولي الأمر", source: "مصدر الدليل", by: "اعتمدها", date: "التاريخ", ready: "الجاهزية", formula: "المعادلة", gaps: "الفجوات", hist: "سجل المسابقات", att: "الحضور", goals: "الأهداف", next: "الخطوات التالية", event: "الفعالية", place: "المركز", award: "الجائزة", needed: "المطلوب", shown: "الحالي", yes: "جاهز", no: "غير جاهز", essential: "أساسية", noSkills: "لا توجد مهارات معتمدة بعد.", none: "لا يوجد." }
    : { skills: "Skills by domain", skill: "Skill", level: "Level", label: "What parents see", source: "Evidence source", by: "Verified by", date: "Date", ready: "Readiness", formula: "Formula", gaps: "Gaps", hist: "Competition history", att: "Attendance", goals: "Goals", next: "Next steps", event: "Event", place: "Place", award: "Award", needed: "Needed", shown: "Shown", yes: "Ready", no: "Not ready yet", essential: "essential", noSkills: "No verified skills yet.", none: "None." };
  const dt = (x: string) => (ar ? fmtDateAr(x) : fmtDate(x));
  const sk = (code: string) => d.skills.find((k) => k.code === code)!;
  const lv = (n: number) => (ar ? LEVEL_NAMES_AR[n] : LEVEL_NAMES[n]);
  const who = (id?: string) => { const pp = d.people.find((x) => x.id === id); return (ar ? pp?.nameAr : undefined) ?? pp?.name ?? ""; };
  const stName = ar && st.nameAr && !hidden ? st.nameAr : nm.name(st.id);
  const ev = earnedEvidence(d.awards, st.id);
  const sections: RSection[] = [];
  const sqs = squadsOfStudent(d, st.id);
  sections.push({ heading: ar ? "ملف الطالب" : "Student", kv: [[ar ? "الاسم" : "Name", stName], [ar ? "الصف" : "Year", String(st.year)], [ar ? "الفرق" : "Squads", sqs.map((q) => (ar ? q.nameAr ?? q.name : q.name)).join(", ") || L.none], ...(hidden ? [] : [[ar ? "الرقم المدرسي" : "School ID", st.misId] as [string, string]])] });
  const tables: RTable[] = [];
  for (const dom of DOMAIN_ORDER) {
    const rows = [...ev.entries()].filter(([code]) => sk(code).domain === dom).sort((a, b) => b[1].level - a[1].level).map(([code, e]) => [ar ? sk(code).parentAr : sk(code).name, lv(e.level), sk(code).parentEn && ar ? "" : sk(code).parentEn, { rubric: ar ? "معايير مسابقة" : "Rubric", teacher: ar ? "اعتماد المعلّم" : "Teacher", artefact: ar ? "عمل مراجَع" : "Artefact", self: ar ? "تقييم ذاتي" : "Self-assessment" }[e.source], who(e.verifiedBy), dt(e.on)] as Cell[]);
    if (rows.length) tables.push({ title: ar ? DOMAIN_LABEL_AR[dom] : DOMAIN_LABEL[dom], csvName: `skills-${dom.toLowerCase()}`, head: ar ? [L.skill, L.level, L.source, L.by, L.date] : [L.skill, L.level, L.label, L.source, L.by, L.date], rows: rows.map((r) => (ar ? [r[0], r[1], r[3], r[4], r[5]] : r)) });
  }
  sections.push({ heading: L.skills, claim: "recorded", tables: tables.length ? tables : undefined, paras: tables.length ? undefined : [L.noSkills] });
  const eds = currentEditions(d, st.id, c.today).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  const thr = Math.round(d.settings.readinessThreshold * 100);
  for (const e of eds) {
    const r = readinessFor(d, st.id, e);
    sections.push({ heading: `${L.ready}: ${ar ? e.nameAr ?? e.name : e.name}`, claim: "worked out", kv: [[L.ready, r.percent === null ? "n/a" : `${r.percent}% (${r.ready ? L.yes : L.no}; ${thr}%)`], [L.formula, `${FORMULA} = ${r.lines.reduce((a, l) => a + l.contribution, 0)} / ${r.totalWeight}`]], tables: r.gaps.length ? [{ title: L.gaps, csvName: `gaps-${e.id}`, head: [L.skill, L.needed, L.shown], rows: r.gaps.map((g) => [(ar ? g.req.skill.parentAr : g.req.skill.name) + (g.req.core ? ` (${L.essential})` : ""), lv(g.req.level), g.earned ? lv(g.earned) : "—"]) }] : undefined });
  }
  const results = d.results.filter((r) => r.studentIds.includes(st.id) && r.releasedOn);
  sections.push({ heading: L.hist, claim: "recorded", tables: results.length ? [{ title: L.hist, csvName: "competition-history", head: [L.event, L.date, L.place, ar ? "المؤشر" : "Index", L.award], rows: results.map((r) => { const e = editionById(d, r.editionId); return [ar ? e.nameAr ?? e.name : e.name, dt(e.startsOn), r.placement && r.fieldSize ? (ar ? `${r.placement} من ${r.fieldSize}` : `${r.placement} of ${r.fieldSize}`) : ar ? "عدد المشاركين غير مسجّل" : "Field size not recorded", r.index !== null ? r.index.toFixed(1) : ar ? "—" : "Left out", r.awardTitle ?? "—"]; }) }] : undefined, paras: results.length ? [`${INDEX_FORMULA}`] : [L.none] });
  const dateOf = new Map(d.sessions.map((x) => [x.id, x.date]));
  const att = d.attendance.filter((a) => a.studentId === st.id && dateOf.has(a.sessionId));
  const counted = att.filter((a) => a.status !== "excused");
  const pres = counted.filter((a) => a.status === "present" || a.status === "late").length;
  sections.push({ heading: L.att, claim: "recorded", paras: [counted.length ? (ar ? `${Math.round((pres / counted.length) * 100)}٪ من ${counted.length} جلسة محتسبة (الجلسات المعذورة غير محتسبة).` : `${Math.round((pres / counted.length) * 100)}% of ${counted.length} counted sessions (${pres} present or late; excused sessions are not counted).`) : L.none] });
  const goals = d.goals.filter((g) => g.studentId === st.id);
  sections.push({ heading: L.goals, tables: goals.length ? [{ title: L.goals, csvName: "goals", head: [L.skill, ar ? "المستوى المستهدف" : "Target level", ar ? "تاريخ الهدف" : "Target date", ar ? "الحالة" : "Status"], rows: goals.map((g) => [ar ? sk(g.skillCode).parentAr : sk(g.skillCode).name, lv(g.targetLevel), dt(g.targetDate), ar ? ({ open: "مفتوح", achieved: "تحقق", dropped: "أُسقط" } as Record<string, string>)[g.status] : g.status]) }] : undefined, paras: goals.length ? undefined : [L.none] });
  const rec = competitionRecommendations(d, st, c.today);
  const lines = [...rec.recommended.map((r) => (ar ? r.reasonAr : r.reasonEn)), ...rec.almost.map((r) => (ar ? r.reasonAr : r.reasonEn))];
  sections.push({ heading: L.next, claim: "worked out", list: lines.length ? lines : [L.none] });
  return { lang, params: [[ar ? "الطالب" : "Student", stName], [ar ? "اللغة" : "Language", ar ? "العربية" : "English"]] as [string, string][], sections: [...sections] };
}

// =============================================================================== 2 squad readiness
function squadReport(c: Ctx, p: Params) {
  const { d, nm } = c;
  const sq = d.squads.find((x) => x.id === p.squadId)!;
  const sr = squadReadiness(d, sq.id, c.today);
  const sections: RSection[] = [];
  const ht = halfTerm(c.today);
  for (const e of sr.editions) {
    sections.push({ heading: e.edition.name, claim: "worked out", paras: [`Ready ${e.readyCount} of ${e.memberCount} (readiness ${sr.thresholdPercent}% or more, and every essential skill met).`],
      tables: [
        { title: "Students", csvName: `students-${e.edition.id}`, head: ["Student", "Readiness %", "Gaps", "What is missing"], numCols: [1, 2], rows: [...e.results].sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0)).map((r) => [nm.name(r.studentId), r.percent ?? "n/a", r.gaps.length, r.gaps.map((g) => `${g.req.skill.name}${g.req.core ? " (essential)" : ""}`).join("; ") || "Nothing"]) },
        { title: "Shared gap list (ranked by how many closing it would make ready)", csvName: `shared-gaps-${e.edition.id}`, head: ["Skill", "Needs level", "Students with this gap", "Would make ready"], numCols: [2, 3], rows: e.gaps.map((g) => [g.skill.name, g.level, g.students.length, g.unblocks]) },
        { title: "Students grouped by what they are missing", csvName: `clusters-${e.edition.id}`, head: ["Skills away", "Students", "Missing"], numCols: [0], rows: e.clusters.map((k) => [k.skillsAway, k.studentIds.map((i) => nm.name(i)).join(", "), k.missing.map((code) => d.skills.find((x) => x.code === code)!.name).join("; ")]) },
      ] });
  }
  sections.push({ heading: "Suggested focus for the next sessions", claim: "worked out", list: sr.focus.map((f) => f.text) });
  const members = d.memberships.filter((m) => m.squadId === sq.id && m.status === "active").map((m) => m.studentId);
  const sess = d.sessions.filter((x) => x.squadId === sq.id && x.date >= ht.start && x.date <= c.today && d.attendance.some((a) => a.sessionId === x.id));
  sections.push({ heading: "Attendance this half-term", claim: "recorded", tables: [{ title: `${sess.length} sessions since ${fmtDate(ht.start)}`, csvName: "attendance", head: ["Student", "Counted sessions", "Present or late", "Rate %"], numCols: [1, 2, 3], rows: members.map((id) => { const r = d.attendance.filter((a) => a.studentId === id && sess.some((x) => x.id === a.sessionId) && a.status !== "excused"); const pr = r.filter((a) => a.status !== "absent").length; return [nm.name(id), r.length, pr, r.length ? Math.round((pr / r.length) * 100) : "n/a"]; }) }] });
  return { params: [["Squad", sq.name], ["Half-term", ht.label]] as [string, string][], sections };
}

// =============================================================================== 3 season review
function seasonReview(c: Ctx, p: Params) {
  const { d, nm } = c;
  const season = d.seasons.find((x) => x.id === p.seasonId) ?? cur(d);
  const prev = d.seasons[d.seasons.indexOf(season) - 1];
  const roll = d.students.filter((x) => x.status === "active").length;
  const parts = participantsOf(d, season.id);
  const eds = d.editions.filter((e) => e.seasonId === season.id);
  const sections: RSection[] = [];
  const bySquad = d.squads.filter((q) => q.seasonId === season.id).map((q) => [q.name, countCell(c, d.memberships.filter((m) => m.squadId === q.id && m.status === "active").length, `Members of ${q.name}`)] as Cell[]);
  const tierStudents = (t: string) => uniq(d.targets.filter((x) => eds.some((e) => e.id === x.editionId && e.tier === t)).flatMap((x) => d.memberships.filter((m) => m.squadId === x.squadId && m.status === "active").map((m) => m.studentId))).length;
  sections.push({ heading: "Participation", claim: "recorded", kv: [["Students taking part", cellOf(c, sup.percent(parts.size, roll, c.lim, { label: "Participation against school roll", denominatorLabel: "students on roll" })) as string]], tables: [{ title: "By squad", csvName: "participation-by-squad", head: ["Squad", "Students"], rows: bySquad }, { title: "By tier of event", csvName: "participation-by-tier", head: ["Tier", "Students entered"], rows: (["school", "inter_school", "emirate", "national", "international"] as const).map((t) => [TIER_LABEL[t], countCell(c, tierStudents(t), `Students entered at ${TIER_LABEL[t]} tier`)]) }] });
  const res = d.results.filter((r) => eds.some((e) => e.id === r.editionId));
  sections.push({ heading: "Results", claim: "recorded", tables: [{ title: "Results and medals", csvName: "results", head: ["Event", "Tier", "Entry", "Place", "Index", "Medal"], rows: res.map((r) => { const e = editionById(d, r.editionId); return [e.name, TIER_LABEL[e.tier], r.studentIds.length === 1 ? nm.name(r.studentIds[0]) : r.entryName, r.placement && r.fieldSize ? `${r.placement} of ${r.fieldSize}` : r.placement ? `${r.placement} (field size not recorded)` : "Not recorded", r.index !== null ? r.index.toFixed(1) : "Left out", medal(r.placement)]; }) }], paras: [`Index: ${INDEX_FORMULA}. A result without a field size is flagged and left out.`] });
  const aw = d.awards.filter((a) => a.status === "verified" && a.on >= season.startsOn && a.on <= season.endsOn);
  const months = uniq(aw.map((a) => monthKey(a.on))).sort();
  const dom = (a: Award) => d.skills.find((k) => k.code === a.skillCode)!.domain;
  const growth: RChart = { title: `Verified skill awards rose to ${Math.max(0, ...months.map((m) => aw.filter((a) => monthKey(a.on) === m).length))} a month at the peak`, unit: "awards", series: months.map((m) => ({ label: m, value: aw.filter((a) => monthKey(a.on) === m).length })) };
  const moves = new Map<string, number>();
  for (const st of uniq(aw.map((a) => a.studentId))) for (const code of uniq(aw.filter((a) => a.studentId === st).map((a) => a.skillCode))) {
    const before = Math.max(0, ...d.awards.filter((a) => a.studentId === st && a.skillCode === code && a.status === "verified" && a.on < season.startsOn).map((a) => a.level));
    const after = Math.max(...aw.filter((a) => a.studentId === st && a.skillCode === code).map((a) => a.level));
    if (before >= 1 && after > before) moves.set(`${LEVEL_NAMES[before]} to ${LEVEL_NAMES[after]}`, (moves.get(`${LEVEL_NAMES[before]} to ${LEVEL_NAMES[after]}`) ?? 0) + 1);
  }
  sections.push({ heading: "Skills growth", claim: "recorded", charts: [growth], tables: [{ title: "Verified awards per month and domain", csvName: "awards-by-month", head: ["Month", ...DOMAIN_ORDER.map((x) => DOMAIN_LABEL[x])], numCols: [1, 2, 3, 4, 5, 6, 7], rows: months.map((m) => [m, ...DOMAIN_ORDER.map((x) => aw.filter((a) => monthKey(a.on) === m && dom(a) === x).length)]) }, { title: "Level moves", csvName: "level-moves", head: ["Move", "Skills"], rows: [...moves.entries()].map(([k, v]) => [k, countCell(c, v, `Level moves ${k}`)]) }] });
  const lines = d.budget.filter((b) => b.seasonId === season.id && b.status === "approved");
  const cats = uniq(lines.map((b) => b.category));
  const spendRow = (name: string, ls: typeof lines) => { const pl = ls.reduce((a, b) => a + b.planned, 0), ac = ls.reduce((a, b) => a + (b.actual ?? 0), 0); return [name, pl, ac, ac - pl]; };
  sections.push({ heading: "Spend against budget", claim: "recorded", paras: [`Season budget AED ${season.budget.toLocaleString("en-GB")}.`], tables: [{ title: "By category (AED)", csvName: "spend-by-category", head: ["Category", "Planned", "Actual", "Variance"], numCols: [1, 2, 3], rows: cats.map((k) => spendRow(k.replace("_", " "), lines.filter((b) => b.category === k))) }, { title: "By event (AED)", csvName: "spend-by-event", head: ["Event", "Planned", "Actual", "Variance"], numCols: [1, 2, 3], rows: uniq(lines.filter((b) => b.editionId).map((b) => b.editionId!)).map((e) => spendRow(editionById(d, e).name, lines.filter((b) => b.editionId === e))) }] });
  const prevN = prev ? participantsOf(d, prev.id).size : 0;
  sections.push({ heading: "Year on year", claim: "recorded", tables: [{ title: "Programme participants", csvName: "year-on-year", head: ["Season", "Students"], rows: [...(prev ? [[prev.name, countCell(c, prevN, prev.name)]] : []), [season.name, countCell(c, parts.size, season.name)]] as Cell[][] }] });
  const best = [...res].filter((r) => r.placement && r.fieldSize).sort((a, b) => (b.index ?? 0) - (a.index ?? 0))[0];
  const hl = [`${parts.size} students took part this season${prev ? `, ${parts.size > prevN ? "up" : "down"} from ${prevN} in ${prev.name}` : ""}.`, `${aw.length} skill awards were verified.`, best ? `The strongest result was ${best.placement} of ${best.fieldSize} at ${editionById(d, best.editionId).name}.` : "No results have been recorded yet.", `${[...moves.values()].reduce((a, b) => a + b, 0)} skills moved up a level.`];
  sections.push({ heading: "Highlights", paras: hl });
  return { params: [["Season", season.name]] as [string, string][], sections };
}

// =============================================================================== 4 cohort coverage
function cohort(c: Ctx, p: Params) {
  const { d } = c;
  const season = d.seasons.find((x) => x.id === p.seasonId) ?? cur(d);
  const prev = d.seasons[d.seasons.indexOf(season) - 1];
  const roll = d.students.filter((x) => x.status === "active");
  const domOfStudent = (sid: string, seasonId: string): Domain[] => uniq(d.memberships.filter((m) => m.studentId === sid && m.status === "active").map((m) => d.squads.find((q) => q.id === m.squadId)!).filter((q) => q.seasonId === seasonId).map((q) => q.discipline));
  const partIds = participantsOf(d, season.id);
  const domains: Domain[] = ["Coding", "Robotics", "AI", "Science"];
  const rows: Cell[][] = [];
  const absent: string[] = [];
  const years = uniq(roll.map((x) => x.year)).sort((a, b) => a - b);
  for (const y of years) {
    const grps = (["F", "M"] as const).map((g) => { const grp = roll.filter((x) => x.year === y && x.gender === g); return { g, grp, part: grp.filter((x) => partIds.has(x.id)) }; });
    // Complement rule: the year total is published, so if one gender is hidden the other must be hidden as well, or the hidden count is just total minus the other.
    const small = grps.map((x) => x.part.length > 0 && x.part.length < c.lim.minCell);
    const forced = grps.map((_, i) => small.some(Boolean) && !small[i] && small.filter(Boolean).length === 1);
    grps.forEach(({ g, grp, part }, i) => {
      const nameG = `Year ${y} ${g === "F" ? "girls" : "boys"}`;
      const why = `hidden because the other gender in Year ${y} is hidden and the year total is published, so this count could be worked out by subtraction`;
      const cnt = (n: number, label: string, force: boolean): Cell => { const f = sup.count(n, c.lim, { label }); return cellOf(c, force ? sup.forceWithhold(f, why) : f); };
      const pct = (force: boolean): Cell => { const f = sup.percent(part.length, grp.length, c.lim, { label: `${nameG}: share of roll`, denominatorLabel: "students in this group" }); return cellOf(c, force ? sup.forceWithhold(f, why) : f); };
      rows.push([`Year ${y}`, g === "F" ? "Girls" : "Boys", grp.length, cnt(part.length, `${nameG} taking part`, forced[i]), pct(forced[i]), ...domains.map((dm) => countCell(c, part.filter((x) => domOfStudent(x.id, season.id).includes(dm)).length, `${nameG} in ${dm}`))]);
      if (grp.length && part.length === 0 && !forced[i]) absent.push(`${nameG}: nobody of ${grp.length} takes part.`);
    });
  }
  const byYear: Cell[][] = years.map((y) => { const grp = roll.filter((x) => x.year === y); const part = grp.filter((x) => partIds.has(x.id)); return [`Year ${y}`, grp.length, countCell(c, part.length, `Year ${y} taking part`), pctCell(c, part.length, grp.length, `Year ${y}: share of roll`, "students in the year")]; });
  for (const dm of domains) for (const y of years) if (!roll.some((x) => x.year === y && partIds.has(x.id) && domOfStudent(x.id, season.id).includes(dm)) && y >= 8) absent.push(`${DOMAIN_LABEL[dm]}: nobody in Year ${y}.`);
  const prevIds = prev ? participantsOf(d, prev.id) : new Set<string>();
  const trend: Cell[][] = years.map((y) => [`Year ${y}`, prev ? countCell(c, roll.filter((x) => x.year === y && prevIds.has(x.id)).length, `Year ${y} in ${prev.name}`) : "n/a", countCell(c, roll.filter((x) => x.year === y && partIds.has(x.id)).length, `Year ${y} in ${season.name}`)]);
  return { params: [["Season", season.name], ["Rule", `No percentage on a base under ${c.lim.minBasePercent}; no count under ${c.lim.minCell}`]] as [string, string][], sections: [
    { heading: "Participation by year group", claim: "recorded" as const, tables: [{ title: "Year groups", csvName: "by-year", head: ["Year", "On roll", "Taking part", "Share of roll"], numCols: [1], rows: byYear }] },
    { heading: "Year group by gender and domain", claim: "recorded" as const, paras: ["Small cells are withheld, and so is anything that could be worked out from a withheld cell and a total."], tables: [{ title: "Counts and share of roll", csvName: "by-year-gender-domain", head: ["Year", "Group", "On roll", "Taking part", "Share of roll", ...domains.map((x) => DOMAIN_LABEL[x])], numCols: [2], rows }] },
    { heading: "Where participation is absent", claim: "recorded" as const, list: absent.length ? absent.slice(0, 30) : ["Every group has someone taking part."] },
    { heading: "Trend on last season", claim: "recorded" as const, tables: [{ title: "Students taking part", csvName: "trend", head: ["Year", prev?.name ?? "Last season", season.name], rows: trend }] },
  ] };
}

// =============================================================================== 5 inspection evidence
function inspection(c: Ctx) {
  const { d } = c;
  const season = cur(d);
  const aw = d.awards.filter((a) => a.status === "verified" && a.on >= season.startsOn);
  const dom = (a: Award) => d.skills.find((k) => k.code === a.skillCode)!.domain;
  const rows: Cell[][] = [];
  const sections: RSection[] = [];
  for (const [strand, doms] of Object.entries(d.settings.inspectionStrands)) {
    const ev = aw.filter((a) => doms.includes(dom(a)));
    const studs = uniq(ev.map((a) => a.studentId));
    const notes = ev.filter((a) => a.note && a.source !== "self").slice(0, 3).map((a) => { const st = d.students.find((x) => x.id === a.studentId)!; return `A Year ${st.year} student: ${d.skills.find((k) => k.code === a.skillCode)!.parentEn}. “${a.note}”`; });
    const comps = uniq(d.competitions.filter((x) => doms.includes(x.discipline) && x.status === "active").map((x) => x.name));
    rows.push([strand, cellOf(c, sup.count(ev.length, c.lim, { label: `${strand}: verified awards`, applyCellRule: false })), countCell(c, studs.length, `${strand}: students`), doms.map((x) => DOMAIN_LABEL[x]).join(", ")]);
    sections.push({ heading: strand, claim: "recorded", kv: [["Domains", doms.map((x) => DOMAIN_LABEL[x]).join(", ")], ["Linked competitions", comps.join("; ") || "None"]], list: notes.length ? notes : ["No evidence notes yet."] });
  }
  return { params: [["Season", season.name]] as [string, string][], sections: [{ heading: "Evidence by strand", claim: "recorded" as const, tables: [{ title: "Counts per strand", csvName: "strands", head: ["Strand", "Verified awards", "Students", "Domains"], rows }] }, ...sections, { heading: "Method", paras: ["Evidence is a skill award a teacher has verified this season. Self-assessments and suggestions that are not yet approved are not counted. Notes are anonymised: they name the year group, not the student. Skill domains are mapped to strands in the school settings."] }] };
}

// =============================================================================== 6 plateau and stretch
function plateau(c: Ctx) {
  const { d, nm } = c;
  const ht = halfTerm(c.today);
  const open = d.flags.filter((f) => !f.resolvedOn);
  const act = { plateau: "Talk to the student about the challenge level and set one new skill goal.", stretch: "Look at a higher-tier competition and agree a stretch goal.", attendance: "Speak to the family personally. The platform never sends this kind of message." } as const;
  const resolved = d.flags.filter((f) => f.resolvedOn && f.resolvedOn >= ht.start);
  return { params: [["Half-term", ht.label]] as [string, string][], sections: [
    { heading: "Open flags", claim: "worked out" as const, tables: [{ title: `${open.length} open`, csvName: "open-flags", head: ["Student", "Flag", "Rule", "Facts", "Suggested action"], rows: open.map((f) => [nm.name(f.studentId), FLAG_LABEL[f.kind], f.rule, factsLine(f as unknown as FlagFinding), act[f.kind]]) }] },
    { heading: "Resolved this term", claim: "recorded" as const, tables: [{ title: `${resolved.length} resolved`, csvName: "resolved-flags", head: ["Student", "Flag", "Resolved", "By", "Note"], rows: resolved.map((f) => [nm.name(f.studentId), FLAG_LABEL[f.kind], fmtDate(f.resolvedOn!), f.resolvedBy === "system" ? "The rules (no longer true)" : d.people.find((p) => p.id === f.resolvedBy)?.name ?? "", f.note ?? ""]) }] },
  ] };
}

// =============================================================================== 7 kit utilisation
function kit(c: Ctx) {
  const { d } = c;
  const days = 120, start = addDays(c.today, -days);
  const used = (assetId: string, from: string, to: string) => d.loans.filter((l) => l.assetId === assetId).reduce((a, l) => { const e = l.returnedOn ?? to; const s = l.issuedOn < from ? from : l.issuedOn; const t = e > to ? to : e; return a + Math.max(0, daysBetween(s, t) + 1); }, 0);
  const durables = d.assets.filter((a) => !a.consumable);
  const row = (a: typeof durables[number]) => { const u = used(a.id, start, c.today); return [a.tag, a.name, a.category, Math.min(100, Math.round((u / days) * 100)), u]; };
  const cats = uniq(durables.map((a) => a.category));
  const idle = durables.filter((a) => used(a.id, addDays(c.today, -60), c.today) === 0);
  const upcoming = d.editions.filter((e) => e.startsOn >= c.today).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  const loansBy = uniq(d.loans.map((l) => l.editionId ?? "")).filter(Boolean);
  return { params: [["Window", `${days} days to ${fmtDate(c.today)}`]] as [string, string][], sections: [
    { heading: "Utilisation", claim: "recorded" as const, paras: [`Share of the last ${days} days each asset was out on loan.`], tables: [{ title: "By asset", csvName: "by-asset", head: ["Tag", "Asset", "Category", "Utilisation %", "Days out"], numCols: [3, 4], rows: durables.map(row) }, { title: "By category", csvName: "by-category", head: ["Category", "Assets", "Average utilisation %"], numCols: [1, 2], rows: cats.map((k) => { const as = durables.filter((a) => a.category === k); return [k, as.length, Math.round(as.reduce((x, a) => x + Math.min(100, (used(a.id, start, c.today) / days) * 100), 0) / as.length)]; }) }] },
    { heading: "Idle assets", claim: "recorded" as const, paras: ["No loan in the last 60 days."], list: idle.length ? idle.map((a) => `${a.tag}: ${a.name}`) : ["None."] },
    { heading: "Loans and damage by event", claim: "recorded" as const, tables: [{ title: "Loans by event", csvName: "loans-by-event", head: ["Event", "Loans", "Still out", "Needs repair or lost"], numCols: [1, 2, 3], rows: loansBy.map((e) => { const ls = d.loans.filter((l) => l.editionId === e); return [editionById(d, e).name, ls.length, ls.filter((l) => !l.returnedOn).length, ls.filter((l) => l.returnCondition === "needs_repair" || l.returnCondition === "lost").length]; }) }] },
    { heading: "Reorder and service due", claim: "worked out" as const, list: [...d.assets.filter((a) => a.consumable && (a.quantity ?? 0) <= (a.reorderAt ?? 0)).map((a) => `Reorder ${a.name}: ${a.quantity} left, reorder at ${a.reorderAt}.`), ...d.assets.filter((a) => (a.serviceDueOn && a.serviceDueOn <= addDays(c.today, 30)) || (a.calibrationDueOn && a.calibrationDueOn <= addDays(c.today, 30))).map((a) => `Service due: ${a.name} (${fmtDate((a.serviceDueOn ?? a.calibrationDueOn)!)}).`), ...d.assets.filter((a) => a.condition === "needs_repair").map((a) => `Repair: ${a.name}.`)] },
    { heading: "Manifests for upcoming events", claim: "recorded" as const, tables: [{ title: "Requests and loans", csvName: "manifests", head: ["Event", "Date", "Kit", "Status"], rows: upcoming.flatMap((e) => [...d.kitRequests.filter((k) => k.editionId === e.id).map((k) => [e.name, fmtDate(e.startsOn), k.text, k.status === "open" ? "Request waiting" : k.status]), ...d.loans.filter((l) => l.editionId === e.id).map((l) => [e.name, fmtDate(e.startsOn), d.assets.find((a) => a.id === l.assetId)!.name, l.returnedOn ? "Returned" : "Issued"])]) }] },
  ] };
}

// =============================================================================== 8 delivery log
function deliveryReport(c: Ctx, p: Params) {
  const { d, nm } = c;
  const m = d.messages.find((x) => x.id === p.messageId) ?? d.messages.find((x) => d.deliveries.some((y) => y.messageId === x.id))!;
  const dels = d.deliveries.filter((x) => x.messageId === m.id);
  return { params: [["Message", m.title], ["Released", m.releasedOn ? fmtDateTime(m.releasedOn) : "Not released"]] as [string, string][], sections: [{ heading: "Deliveries", claim: "recorded" as const, tables: [{ title: `${dels.length} families`, csvName: "deliveries", head: ["Family", "Students", "Language", "Channel planned", "Channel used", "Status", "Sent", "Opened", "Error"], rows: dels.map((x) => [d.guardians.find((g) => g.id === x.guardianId)!.name, x.studentIds.map((i) => nm.name(i)).join("; "), x.lang === "ar" ? "Arabic" : "English", CHANNEL_LABEL[x.planned], x.used ? CHANNEL_LABEL[x.used] : "", x.status.replace(/_/g, " "), x.sentAt ?? "", x.openedAt ?? "", x.error ?? ""]) }] }] };
}

// =============================================================================== 9 attendance register
function register(c: Ctx, p: Params) {
  const { d, nm } = c;
  const sq = d.squads.find((x) => x.id === p.squadId)!;
  const to = p.to ?? c.today, from = p.from ?? addDays(to, -56);
  const sess = d.sessions.filter((x) => x.squadId === sq.id && x.date >= from && x.date <= to && d.attendance.some((a) => a.sessionId === x.id)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const members = d.memberships.filter((m) => m.squadId === sq.id && m.status === "active").map((m) => m.studentId);
  const code = { present: "P", late: "L", absent: "A", excused: "E" } as const;
  const rows = members.map((id) => { const r = sess.map((x) => d.attendance.find((a) => a.sessionId === x.id && a.studentId === id)?.status); const counted = r.filter((x) => x && x !== "excused"); const pr = counted.filter((x) => x !== "absent").length; return [nm.name(id), ...r.map((x) => (x ? code[x] : "")), counted.length ? `${Math.round((pr / counted.length) * 100)}%` : "n/a"] as Cell[]; });
  return { params: [["Squad", sq.name], ["From", fmtDate(from)], ["To", fmtDate(to)]] as [string, string][], sections: [{ heading: "Register", claim: "recorded" as const, paras: ["P present, L late, A absent, E excused. Rates leave excused sessions out."], tables: [{ title: `${sess.length} sessions`, csvName: "register", head: ["Student", ...sess.map((x) => fmtDate(x.date).replace(/ 20\d\d$/, "")), "Rate"], rows }] }] };
}
void LEVEL_NAMES_AR; void TIER_LABEL_AR; void DOMAIN_LABEL_AR; void audience; void FLAG_TEXT; void (null as unknown as Student);
