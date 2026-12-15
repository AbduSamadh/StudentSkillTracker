/**
 * Deterministic seed for Falcon Heights Academy (demo). Everything is relative to DEMO_TODAY, so the
 * "next 30 days" and "this half-term" windows always have content. Ports the story from
 * backend/app/seed/demo.py (see SPEC.md section 5 for the fourteen beats).
 */
import type {
  Asset, Award, AwardSource, AwardStatus, BudgetLine, Competition, Consent, ConsentRequest, Dataset, Delivery, Edition, ExamWindow, Goal, Guardian, KitRequest,
  Level, Loan, Membership, Message, Person, Requirement, Result, RubricCriterion, Season, Settings, Squad, State, Student, TargetEdition, Template, Tier, TrainingSession, AttendanceRecord, AttendanceStatus, ActivityEntry, Domain,
} from "../types";
import { addDays, DEMO_TIME, DEMO_TODAY, fmtDate, weekday, year } from "../logic/dates";
import { performanceIndex } from "../logic/performance";
import { syncFlags } from "../logic/flags";
import { generateNotes } from "../logic/insights";
import { renderTemplate, msgVars, isolateLatin } from "../logic/render";
import { Rng } from "./prng";
import { loadTaxonomy } from "./taxonomy";
import { TEMPLATES } from "./reference";
import { ARAB_BOYS, ARAB_FAMILIES, ARAB_GIRLS, FAMILIES, OTHER_BOYS, OTHER_FAMILIES, OTHER_GIRLS, arName } from "./names";

export const SEED_VERSION = 3;
const SCHOOL = { name: "Falcon Heights Academy (demo)", nameAr: "أكاديمية فالكون هايتس (تجريبية)", code: "demo" };

export const DEFAULT_SETTINGS: Settings = {
  readinessThreshold: 0.8,
  plateauDays: 90,
  attendanceConcern: 0.6,
  quietStart: "20:00",
  quietEnd: "07:00",
  weeklyCap: 3,
  minBasePercent: 20,
  minCell: 5,
  studentPortalMinYear: 9,
  tierWeights: { school: 0.62, inter_school: 0.75, emirate: 0.84, national: 1.0, international: 1.18 },
  inspectionStrands: {
    "Innovation, enterprise and entrepreneurship": ["Design", "Engineering", "AI"],
    "Learning skills: critical thinking and problem solving": ["Coding", "Robotics", "Science"],
    "Learning skills: collaboration and communication": ["Collaboration"],
  },
};

export const PERSONAS: Person[] = [
  { id: "p-sara", name: "Sara Haddad", nameAr: "سارة حداد", role: "teacher", roleLabel: "Teacher / coach", lang: "en", blurb: "Coaches Robotics A (Senior) and Robotics B (Junior)." },
  { id: "p-daniel", name: "Daniel Okafor", role: "teacher", roleLabel: "Teacher / coach", lang: "en", blurb: "Coaches Code Club and AI Lab." },
  { id: "p-priya", name: "Priya Nair", role: "teacher", roleLabel: "Teacher and parent", alsoParent: true, guardianId: "g-priya", lang: "en", blurb: "Coaches the Science Fair team, and has a child in Year 7." },
  { id: "p-omar", name: "Omar Khalil", role: "admin", roleLabel: "Programme admin", lang: "en", blurb: "Releases messages, runs imports, kit, budget lines and templates." },
  { id: "p-mariam", name: "Dr Mariam Al Suwaidi", nameAr: "د. مريم السويدي", role: "leader", roleLabel: "School leader", lang: "en", blurb: "Sees the six numbers, approves spend and runs reports." },
  { id: "p-falasi", name: "Mariam Al Falasi", nameAr: "مريم الفلاسي", role: "parent", roleLabel: "Parent", guardianId: "g-falasi", lang: "ar", blurb: "Parent of Hamda (Year 9) and Saeed (Year 6). Arabic by default." },
  { id: "p-aarav", name: "Aarav Sharma", role: "student", roleLabel: "Student, Year 10", studentId: "st-aarav", lang: "en", blurb: "Student portal." },
  { id: "p-garcia", name: "Carmen Garcia", nameAr: "كارمن غارسيا", role: "parent", roleLabel: "Parent", guardianId: "g-garcia", lang: "en", blurb: "Parent of Leen (Year 8). Leen's own portal is closed; the parent portal is open." },
  { id: "p-leen", name: "Leen Garcia", nameAr: "لين غارسيا", role: "student", roleLabel: "Student, Year 8", studentId: "st-leen", lang: "en", blurb: "The student portal is closed until Year 9." },
];

const DOMAIN_REQ: Record<string, string[]> = {
  Robotics: ["ROBO.BUILD.02", "ROBO.SENS.02", "ROBO.SENS.05", "ROBO.CTRL.01", "ROBO.CTRL.05", "ROBO.STRAT.02", "PROG.LOOP.02", "PROG.COND.03", "COL.TEAM.01", "COL.COMM.03"],
  Coding: ["PROG.ALGO.02", "PROG.LOOP.02", "PROG.COND.03", "PROG.DATA.03", "PROG.MOD.02", "PROG.DBG.02", "PROG.COMP.02"],
  AI: ["AI.CONC.02", "AI.DATA.01", "AI.DATA.05", "AI.ML.01", "AI.ML.02", "AI.ETH.01", "AI.APP.01", "COL.COMM.05", "DES.UX.01"],
  Science: ["SCI.INQ.01", "SCI.INQ.03", "SCI.DATA.02", "SCI.DATA.03", "SCI.EXPL.01", "SCI.COMM.01", "SCI.COMM.03"],
};

const pad = (n: number, w = 3) => String(n).padStart(w, "0");
const iso = (d: string, t = DEMO_TIME) => `${d}T${t}`;

export function buildSeed(): State {
  const rng = new Rng(42);
  const today = DEMO_TODAY;
  const D = (n: number) => addDays(today, n);
  const year0 = 2026;
  const skills = loadTaxonomy();
  const codeOk = new Set(skills.map((s) => s.code));
  let seq = 0;
  const nid = (p: string) => `${p}${++seq}`;

  // ---------------------------------------------------------------- people, seasons, windows
  const people = PERSONAS.map((p) => ({ ...p }));
  const seasons: Season[] = [
    { id: "se-prev", name: "2025–26", startsOn: "2025-08-15", endsOn: "2026-07-15", budget: 48000, allocations: { entry_fee: 2500, kit: 16000, transport: 2000, cover: 1500, accommodation: 0, other: 3000 } },
    { id: "se-cur", name: "2026–27", startsOn: "2026-08-15", endsOn: "2027-07-15", budget: 60000, allocations: { entry_fee: 6000, kit: 22000, transport: 4000, cover: 3000, accommodation: 12000, other: 5000 } },
  ];
  const examWindows: ExamWindow[] = [
    { id: "ex-1", name: "Term 2 assessments", startsOn: D(63), endsOn: D(67), years: [] },
    { id: "ex-2", name: "Mock examinations (Years 11 and 13)", startsOn: D(105), endsOn: D(116), years: [11, 13] },
  ];

  // ---------------------------------------------------------------- competitions and editions
  const comp = (id: string, name: string, nameAr: string, organiser: string, discipline: Domain, tier: Tier, format: "team" | "individual", typicalField: number, extra: Partial<Competition> = {}): Competition =>
    ({ id, name, nameAr, organiser, discipline, tier, format, typicalField, status: "active", ...extra });
  const competitions: Competition[] = [
    comp("c-grc", "Gulf Robotics Challenge", "تحدي الخليج للروبوتات", "Gulf Robotics Association", "Robotics", "emirate", "team", 28),
    comp("c-ycc", "Young Coders Cup", "كأس المبرمجين الصغار", "Inter-school Computing Network", "Coding", "inter_school", "individual", 40),
    comp("c-ai", "National AI Innovation Award", "جائزة الابتكار الوطنية في الذكاء الاصطناعي", "National Innovation Council", "AI", "national", "team", 60),
    comp("c-sci", "School Science & Engineering Fair", "معرض العلوم والهندسة المدرسي", "Falcon Heights Academy", "Science", "school", "individual", 35),
    comp("c-eng", "International Junior Engineering Olympiad", "الأولمبياد الدولي للهندسة للناشئين", "Junior Engineering Olympiad Committee", "Engineering", "international", "team", 120),
    comp("c-des", "Inter-school Design Sprint", "سباق التصميم بين المدارس", "Design Educators Forum", "Design", "inter_school", "team", 18),
    comp("c-spr", "School Coding Sprint", "سباق البرمجة المدرسي", "Falcon Heights Academy", "Coding", "school", "individual", 24),
    comp("c-cyb", "Inter-school Cyber Challenge", "تحدي الأمن السيبراني بين المدارس", "Inter-school Computing Network", "Coding", "inter_school", "team", 30, { status: "proposed", proposedBy: "p-daniel", note: "A beginner-friendly capture-the-flag for Years 9 to 11. Online, one afternoon, no entry fee." }),
  ];

  const rubric: RubricCriterion[] = [
    { key: "robot_design", label: "Robot design", max: 4, skillCode: "ROBO.BUILD.02", levelIfMet: 3, threshold: 0.75 },
    { key: "programming", label: "Programming", max: 4, skillCode: "PROG.LOOP.02", levelIfMet: 3, threshold: 0.75 },
    { key: "strategy", label: "Mission strategy", max: 4, skillCode: "ROBO.STRAT.02", levelIfMet: 3, threshold: 0.75 },
    { key: "core_values", label: "Core values", max: 4, skillCode: "COL.CIT.01", levelIfMet: 3, threshold: 0.75 },
  ];
  const ed = (id: string, compId: string, seasonId: string, name: string, start: string, days: number, o: Partial<Edition> & { venue: string }): Edition => {
    const c = competitions.find((x) => x.id === compId)!;
    return { id, competitionId: compId, seasonId, name, tier: c.tier, startsOn: start, endsOn: addDays(start, days - 1), fee: 0, expectedField: null, yearMin: null, yearMax: null, ...o };
  };
  const editions: Edition[] = [
    ed("e-grc-prev", "c-grc", "se-prev", `Gulf Robotics Challenge ${year0 - 1} — Emirate Qualifier`, D(-330), 2, { venue: "Dubai Exhibition Centre", fee: 600, expectedField: 28, yearMin: 6, yearMax: 12, rubric, stage: "Emirate qualifier" }),
    ed("e-ycc-prev", "c-ycc", "se-prev", `Young Coders Cup ${year0 - 1}`, D(-300), 1, { venue: "Online", fee: 100, expectedField: 40, yearMin: 7, yearMax: 11 }),
    ed("e-sci-prev", "c-sci", "se-prev", `School Science & Engineering Fair ${year0 - 1}`, D(-280), 1, { venue: "School hall", expectedField: 35, yearMin: 5, yearMax: 12 }),
    ed("e-scrim", "c-grc", "se-cur", `GRC Practice Scrimmage ${year0}`, D(-10), 1, { tier: "school", venue: "School hall", expectedField: 6, yearMin: 6, yearMax: 12, rubric, stage: "School scrimmage" }),
    ed("e-grc-cur", "c-grc", "se-cur", `Gulf Robotics Challenge ${year0} — Emirate Qualifier`, D(40), 2, { venue: "Dubai Exhibition Centre", fee: 650, expectedField: 30, yearMin: 6, yearMax: 12, regOpens: D(-30), regCloses: D(25), rubric, stage: "Emirate qualifier", registrationUrl: "https://robotics.example/register" }),
    ed("e-grc-final", "c-grc", "se-cur", `Gulf Robotics Challenge ${year0 + 1} — National Final`, D(160), 2, { tier: "national", venue: "Abu Dhabi National Exhibition Centre", fee: 900, expectedField: 24, yearMin: 6, yearMax: 12, regOpens: D(60), regCloses: D(130), stage: "National final" }),
    ed("e-ycc-cur", "c-ycc", "se-cur", `Young Coders Cup ${year0}`, D(64), 2, { venue: "Online", fee: 120, expectedField: 40, yearMin: 7, yearMax: 11, regOpens: D(-20), regCloses: D(45) }),
    ed("e-spr", "c-spr", "se-cur", `School Coding Sprint ${year0}`, D(9), 1, { venue: "Computer lab 1", expectedField: 24, yearMin: 7, yearMax: 12, regOpens: D(-14), regCloses: D(5) }),
    ed("e-ai-cur", "c-ai", "se-cur", `National AI Innovation Award ${year0 + 1}`, D(24), 1, { venue: "Abu Dhabi", expectedField: 60, yearMin: 9, yearMax: 13, regOpens: D(-5), regCloses: D(20) }),
    ed("e-des-cur", "c-des", "se-cur", `Inter-school Design Sprint ${year0 + 1}`, D(24), 1, { venue: "Design District", fee: 150, expectedField: 18, yearMin: 7, yearMax: 12, regOpens: D(-15), regCloses: D(14) }),
    ed("e-sci-cur", "c-sci", "se-cur", `School Science & Engineering Fair ${year0 + 1}`, D(105), 1, { venue: "School hall", expectedField: 35, yearMin: 5, yearMax: 12 }),
    ed("e-eng-cur", "c-eng", "se-cur", `International Junior Engineering Olympiad ${year0 + 1}`, D(190), 3, { venue: "Doha", fee: 2400, expectedField: 120, yearMin: 10, yearMax: 13, regOpens: D(-10), regCloses: D(120) }),
  ];

  const AR_ED: Record<string, [string, string]> = {"e-grc-prev": ["تحدي الخليج للروبوتات 2025 — التصفيات على مستوى الإمارة", "مركز دبي للمعارض"], "e-ycc-prev": ["كأس المبرمجين الصغار 2025", "عبر الإنترنت"], "e-sci-prev": ["معرض العلوم والهندسة المدرسي 2025", "قاعة المدرسة"], "e-scrim": ["تجربة تحدّي الخليج للروبوتات 2026", "قاعة المدرسة"], "e-grc-cur": ["تحدي الخليج للروبوتات 2026 — التصفيات على مستوى الإمارة", "مركز دبي للمعارض"], "e-grc-final": ["تحدي الخليج للروبوتات 2027 — النهائي الوطني", "المركز الوطني للمعارض في أبوظبي"], "e-ycc-cur": ["كأس المبرمجين الصغار 2026", "عبر الإنترنت"], "e-spr": ["سباق البرمجة المدرسي 2026", "مختبر الحاسوب 1"], "e-ai-cur": ["جائزة الابتكار الوطنية في الذكاء الاصطناعي 2027", "أبوظبي"], "e-des-cur": ["سباق التصميم بين المدارس 2027", "حي دبي للتصميم"], "e-sci-cur": ["معرض العلوم والهندسة المدرسي 2027", "قاعة المدرسة"], "e-eng-cur": ["الأولمبياد الدولي للهندسة للناشئين 2027", "الدوحة"]};
  for (const e of editions) { const a = AR_ED[e.id]; if (a) { e.nameAr = a[0]; e.venueAr = a[1]; } }
  const requirements: Requirement[] = [];
  const reqs = (compId: string, items: [string, Level, number, boolean][], editionId: string | null = null) => {
    for (const [code, level, weight, core] of items) {
      if (!codeOk.has(code)) throw new Error(`Unknown skill ${code}`);
      requirements.push({ id: nid("rq"), competitionId: compId, editionId, skillCode: code, level, weight, core, removed: false });
    }
  };
  reqs("c-grc", [["ROBO.BUILD.02", 2, 1, false], ["ROBO.SENS.02", 3, 3, true], ["ROBO.SENS.05", 2, 1, false], ["ROBO.CTRL.01", 3, 3, true], ["ROBO.CTRL.05", 3, 3, false], ["ROBO.STRAT.02", 2, 1, false], ["PROG.LOOP.02", 3, 1.5, true], ["PROG.COND.03", 2, 1, false], ["COL.TEAM.01", 2, 1, false], ["COL.COMM.03", 2, 1, false]]);
  reqs("c-ycc", [["PROG.ALGO.02", 2, 1, false], ["PROG.LOOP.02", 3, 2, true], ["PROG.COND.03", 3, 2, true], ["PROG.DATA.03", 2, 1, false], ["PROG.MOD.02", 2, 1, false], ["PROG.DBG.02", 2, 1, false], ["PROG.COMP.02", 2, 1, false]]);
  reqs("c-ai", [["AI.CONC.02", 3, 1, false], ["AI.DATA.01", 3, 1, false], ["AI.DATA.05", 2, 1, false], ["AI.ML.01", 3, 2, true], ["AI.ML.02", 2, 1, false], ["AI.ETH.01", 3, 2, true], ["AI.APP.01", 3, 1, false], ["COL.COMM.05", 3, 1, false], ["DES.UX.01", 2, 1, false]]);
  reqs("c-sci", [["SCI.INQ.01", 2, 1, false], ["SCI.INQ.03", 3, 2, true], ["SCI.DATA.02", 3, 1, false], ["SCI.DATA.03", 2, 1, false], ["SCI.EXPL.01", 3, 2, true], ["SCI.COMM.01", 3, 1, false], ["SCI.COMM.03", 2, 1, false]]);
  reqs("c-eng", [["ENG.DP.01", 3, 1, false], ["ENG.DP.03", 3, 1, false], ["ENG.DP.04", 3, 2, true], ["ENG.CAD.01", 3, 1, false], ["ENG.TEST.01", 3, 1, false], ["ENG.STRUCT.03", 2, 1, false], ["COL.TEAM.02", 3, 1, false]]);
  reqs("c-des", [["DES.UX.01", 2, 1, false], ["DES.UX.03", 2, 1, false], ["DES.CREAT.01", 3, 2, true], ["DES.VIS.01", 2, 1, false], ["COL.COMM.05", 2, 1, false]]);
  reqs("c-spr", [["PROG.ALGO.02", 2, 1, false], ["PROG.LOOP.02", 2, 1, false], ["PROG.DBG.02", 2, 1, false]]);
  // The National Final asks for more than the qualifier: proportional control (core) and Advanced autonomy (core).
  reqs("c-grc", [["ROBO.CTRL.02", 3, 2, true], ["ROBO.CTRL.05", 4, 2, true]], "e-grc-final");

  // ---------------------------------------------------------------- students and guardians
  const students: Student[] = [];
  const guardians: Guardian[] = [];
  const mkGuardian = (id: string, name: string, lang: "en" | "ar", channel: Guardian["channel"], email: string, rel = "parent", withWa = true, nameAr?: string): Guardian => {
    const g: Guardian = { id, name, nameAr, email, phone: `+97150${rng.int(1000000, 9999999)}`, whatsapp: withWa ? `+97155${rng.int(1000000, 9999999)}` : undefined, lang, channel, relationship: rel, optOuts: [] };
    guardians.push(g);
    return g;
  };
  const mkStudent = (id: string, given: string, family: string, yr: number, gender: "F" | "M", nameAr?: string): Student => {
    const s: Student = { id, misId: `S${pad(students.length + 1, 5)}`, given, family, nameAr: nameAr ?? arName(given, family), year: yr, gender, dob: `${2026 - (yr + 5)}-${pad(rng.int(1, 12), 2)}-${pad(rng.int(1, 28), 2)}`, house: rng.pick(["Falcon", "Oryx", "Ghaf", "Dhow"]), enrolledOn: `${year0 - 3}-08-25`, guardianIds: [], status: "active" };
    students.push(s);
    return s;
  };
  const link = (s: Student, g: Guardian) => { s.guardianIds.push(g.id); };

  const gFalasi = mkGuardian("g-falasi", "Mariam Al Falasi", "ar", "whatsapp", "parent@family.example", "mother", true, "مريم الفلاسي");
  const hamda = mkStudent("st-hamda", "Hamda", "Al Falasi", 9, "F", "حمدة الفلاسي");
  const saeed = mkStudent("st-saeed", "Saeed", "Al Falasi", 6, "M", "سعيد الفلاسي");
  link(hamda, gFalasi); link(saeed, gFalasi);
  const yousef = mkStudent("st-yousef", "Yousef", "Al Mansoori", 8, "M", "يوسف المنصوري");
  link(yousef, mkGuardian("g-mansoori", "Khalid Al Mansoori", "ar", "whatsapp", "k.mansoori@family.example", "father", true, "خالد المنصوري"));
  const aarav = mkStudent("st-aarav", "Aarav", "Sharma", 10, "M");
  link(aarav, mkGuardian("g-sharma", "Neha Sharma", "en", "email", "neha.sharma@family.example", "mother"));
  const rohan = mkStudent("st-rohan", "Rohan", "Nair", 7, "M");
  const gPriya = mkGuardian("g-priya", "Priya Nair", "en", "email", "priya.nair@family.example", "mother");
  link(rohan, gPriya);
  const leen = mkStudent("st-leen", "Leen", "Garcia", 8, "F", "لين غارسيا");
  link(leen, mkGuardian("g-garcia", "Carmen Garcia", "en", "email", "carmen.garcia@family.example", "mother"));

  const taken = new Set(students.map((s) => `${s.given} ${s.family}`));
  const siblingPool: Guardian[] = [];
  for (let i = 0; i < 154; i++) {
    const gender: "F" | "M" = ((i % 8) + Math.floor(i / 8)) % 2 === 0 ? "F" : "M";
    const arab = rng.chance(0.26);
    let given = "", family = "";
    for (let tries = 0; tries < 40; tries++) {
      family = arab ? rng.pick(ARAB_FAMILIES) : rng.pick(OTHER_FAMILIES);
      given = arab ? rng.pick(gender === "F" ? ARAB_GIRLS : ARAB_BOYS) : rng.pick(gender === "F" ? OTHER_GIRLS : OTHER_BOYS);
      if (!taken.has(`${given} ${family}`)) break;
    }
    taken.add(`${given} ${family}`);
    const s = mkStudent(`st-${pad(i + 1)}`, given, family, 6 + (i % 8), gender);
    if (siblingPool.length && rng.chance(0.12)) { link(s, siblingPool.pop()!); continue; }
    const lang = arab && rng.chance(0.85) ? "ar" : "en";
    const channel = rng.choices(["whatsapp", "email", "in_app"] as const, [5, 4, 1]);
    const gname = `${rng.pick(gender === "F" ? OTHER_BOYS.concat(ARAB_BOYS) : OTHER_GIRLS.concat(ARAB_GIRLS))} ${family}`;
    const g = mkGuardian(`g-${pad(i + 1)}`, gname, lang, channel, `family${pad(i + 1)}@family.example`);
    link(s, g);
    if (rng.chance(0.3)) link(s, mkGuardian(`g-${pad(i + 1)}b`, `${rng.pick(OTHER_GIRLS)} ${family}`, lang, "email", `family${pad(i + 1)}b@family.example`, "parent", false));
    siblingPool.push(g);
  }
  for (const g of guardians) if (!g.nameAr) { const [gv, ...rest] = g.name.split(" "); g.nameAr = arName(gv, rest.join(" ")); }
  // some families have stopped celebration messages (beat 10)
  rng.sample(guardians.filter((g) => g.id.startsWith("g-0")), 9).forEach((g) => g.optOuts.push("celebration"));

  // ---------------------------------------------------------------- consent
  const consents: Consent[] = [];
  const decided = iso(`${year0}-08-28`, "09:00");
  const noMedia = new Set(["st-yousef"]); // keeps the random stream as it was; Yousef is granted consent below
  for (const s of students) {
    const yes = !noMedia.has(s.id) && (["st-hamda", "st-aarav", "st-saeed"].includes(s.id) || rng.chance(0.85));
    if (yes) consents.push({ id: nid("cn"), studentId: s.id, purpose: "media", decision: "granted", decidedOn: decided, method: "mis_import", version: 1, by: "School (MIS import)" });
    if (s.year + 5 < 13) consents.push({ id: nid("cn"), studentId: s.id, purpose: "data_processing", decision: "granted", decidedOn: decided, method: "paper" });
  }

  // ---------------------------------------------------------------- squads
  const squads: Squad[] = [
    { id: "sq-roboA", name: "Robotics A (Senior)", seasonId: "se-cur", discipline: "Robotics", coachId: "p-sara" },
    { id: "sq-roboB", name: "Robotics B (Junior)", seasonId: "se-cur", discipline: "Robotics", coachId: "p-sara" },
    { id: "sq-code", name: "Code Club", seasonId: "se-cur", discipline: "Coding", coachId: "p-daniel" },
    { id: "sq-ai", name: "AI Lab", seasonId: "se-cur", discipline: "AI", coachId: "p-daniel" },
    { id: "sq-sci", name: "Science Fair Team", seasonId: "se-cur", discipline: "Science", coachId: "p-priya" },
    { id: "sq-roboP", name: "Robotics 2025–26", seasonId: "se-prev", discipline: "Robotics", coachId: "p-sara" },
    { id: "sq-codeP", name: "Code Club 2025–26", seasonId: "se-prev", discipline: "Coding", coachId: "p-daniel" },
    { id: "sq-sciP", name: "Science Fair Team 2025–26", seasonId: "se-prev", discipline: "Science", coachId: "p-priya" },
  ];
  const AR_SQ: Record<string, string> = { "sq-roboA": "الروبوتات (أ) للكبار", "sq-roboB": "الروبوتات (ب) للصغار", "sq-code": "نادي البرمجة", "sq-ai": "مختبر الذكاء الاصطناعي", "sq-sci": "فريق معرض العلوم" };
  for (const q of squads) q.nameAr = AR_SQ[q.id];
  const targetsOf: Record<string, string[]> = {
    "sq-roboA": ["e-grc-cur", "e-grc-final", "e-scrim"],
    "sq-roboB": ["e-grc-cur", "e-scrim"],
    "sq-code": ["e-ycc-cur", "e-spr"],
    "sq-ai": ["e-ai-cur", "e-des-cur"], // double-booked on purpose (beat 6)
    "sq-sci": ["e-sci-cur"],
    "sq-roboP": ["e-grc-prev"],
    "sq-codeP": ["e-ycc-prev"],
    "sq-sciP": ["e-sci-prev"],
  };
  const targets: TargetEdition[] = Object.entries(targetsOf).flatMap(([squadId, eds]) => eds.map((editionId) => ({ squadId, editionId })));

  const memberships: Membership[] = [];
  const members: Record<string, Student[]> = {};
  const used = new Set<string>();
  const pick = (years: number[], n: number, exclude: Set<string>, extra?: (s: Student) => boolean) => {
    const pool = students.filter((s) => years.includes(s.year) && !exclude.has(s.id) && s.status === "active" && (!extra || extra(s)));
    return rng.shuffle(pool).slice(0, n);
  };
  const rolesFor: Record<string, string[]> = { Robotics: ["driver", "programmer", "builder", "presenter"], Coding: ["programmer"], AI: ["data lead", "programmer", "presenter"], Science: ["researcher", "presenter"] };
  const enrol = (squadId: string, list: Student[], joined: string) => {
    members[squadId] = list;
    const disc = squads.find((s) => s.id === squadId)!.discipline;
    list.forEach((s, i) => { used.add(s.id); memberships.push({ squadId, studentId: s.id, joinedOn: joined, role: rolesFor[disc][i % rolesFor[disc].length], reserve: i >= 8, status: "active" }); });
  };
  const seniorFour = pick([9, 10, 11], 4, new Set([hamda.id, aarav.id]));
  const exceptA = new Set([hamda.id, aarav.id, ...seniorFour.map((s) => s.id)]);
  enrol("sq-roboA", [hamda, ...seniorFour, ...pick([9, 10, 11], 4, exceptA)], `${year0 - 1}-09-01`);
  enrol("sq-roboB", [yousef, saeed, ...pick([6, 7, 8], 7, new Set([yousef.id, saeed.id, rohan.id, leen.id, ...used]))], `${year0 - 1}-09-01`);
  enrol("sq-code", [aarav, ...pick([7, 8, 9, 10], 9, new Set([aarav.id, rohan.id, leen.id, ...used]))], `${year0 - 1}-09-01`);
  const yr13girls = pick([13], 2, used, (s) => s.gender === "F"); // beat 14: a very small group
  enrol("sq-ai", [...yr13girls, ...pick([9, 10, 11, 12, 13], 6, new Set([...used, ...yr13girls.map((s) => s.id)]), (s) => !(s.year === 13 && s.gender === "F"))], `${year0}-09-01`);
  enrol("sq-sci", [rohan, ...pick([7, 8, 9, 10, 11], 9, new Set([rohan.id, leen.id, ...used]))], `${year0}-09-01`);
  enrol("sq-roboP", [hamda, yousef, ...seniorFour, ...pick([8, 9, 10], 2, new Set([hamda.id, yousef.id, ...seniorFour.map((s) => s.id)]))], `${year0 - 1}-09-01`);
  enrol("sq-codeP", [aarav, ...members["sq-code"].slice(1, 4), ...pick([8, 9, 10], 3, new Set([aarav.id, ...members["sq-code"].map((s) => s.id)]))], `${year0 - 1}-09-01`);
  enrol("sq-sciP", pick([7, 8, 9, 10, 11], 9, new Set([...members["sq-sci"].map((s) => s.id)])), `${year0 - 1}-09-01`);

  // ---------------------------------------------------------------- skill awards
  const awards: Award[] = [];
  const coachOf = (squadId: string) => squads.find((s) => s.id === squadId)!.coachId;
  const award = (s: Student, code: string, level: Level, on: string, by: string, o: { source?: AwardSource; note?: string; status?: AwardStatus; resultId?: string; criterion?: string } = {}) => {
    if (!codeOk.has(code)) throw new Error(`Unknown skill ${code}`);
    const status = o.status ?? "verified";
    awards.push({ id: nid("aw"), studentId: s.id, skillCode: code, level, on, source: o.source ?? "teacher", status, proposedBy: by, verifiedBy: status === "verified" ? by : undefined, note: o.note, resultId: o.resultId, criterion: o.criterion });
  };
  const special = new Set([hamda.id, yousef.id, aarav.id, ...seniorFour.map((s) => s.id)]);
  const notesPool = ["Observed at training", "Shown in a timed task", "Demonstrated while explaining it to a team-mate", "Checked against the rubric at training", "Worked through it without prompts"];
  for (const sq of ["sq-roboA", "sq-roboB", "sq-code", "sq-ai", "sq-sci"]) {
    const disc = squads.find((s) => s.id === sq)!.discipline;
    for (const st of members[sq]) {
      if (special.has(st.id)) continue;
      const ability = rng.float(0.35, 0.95);
      for (const c of DOMAIN_REQ[disc]) {
        if (rng.chance(0.2)) continue;
        const lvl = Math.max(1, Math.min(4, Math.round(ability * 4 + rng.float(-0.8, 0.6)))) as Level;
        award(st, c, lvl, D(-rng.int(5, 200)), coachOf(sq), { note: rng.pick(notesPool) });
      }
    }
  }
  // last season's evidence, so growth over two seasons is visible
  for (const sq of ["sq-roboP", "sq-codeP", "sq-sciP"]) {
    const disc = squads.find((s) => s.id === sq)!.discipline;
    for (const st of members[sq]) {
      if (special.has(st.id)) continue;
      for (const c of rng.sample(DOMAIN_REQ[disc], 5)) award(st, c, Math.max(1, Math.min(3, rng.int(1, 3))) as Level, D(-rng.int(230, 340)), coachOf(sq), { note: "Verified at training last season" });
    }
  }
  // wider evidence from earlier years: a few skills outside the squad's own competitions
  for (const sq of ["sq-roboA", "sq-roboB", "sq-code", "sq-ai", "sq-sci"]) {
    for (const st of members[sq]) {
      if (special.has(st.id)) continue;
      const pool = skills.filter((k) => !DOMAIN_REQ[squads.find((x) => x.id === sq)!.discipline].includes(k.code) && (k.typicalYear ?? 6) <= st.year && !k.code.startsWith("ROBO.CTRL"));
      for (const k of rng.sample(pool, 3)) award(st, k.code, rng.choices([1, 2, 3] as Level[], [3, 4, 2]), D(-rng.int(210, 420)), coachOf(sq), { note: "Verified in class or at a club session" });
    }
  }
  // Hamda: Developing -> Secure on nested loops this half-term; strong elsewhere; no ROBO.CTRL.02 for the National Final (beat 1)
  award(hamda, "PROG.LOOP.02", 2, D(-140), "p-sara", { note: "Loop with counter; exit condition needed help" });
  award(hamda, "PROG.LOOP.02", 3, D(-12), "p-sara", { note: "Wrote nested loops with a sensor exit at the scrimmage" });
  award(hamda, "PROG.LOOP.02", 3, D(-6), "p-sara", { note: "Repeated independently in training" });
  for (const [c, l] of [["ROBO.BUILD.02", 3], ["ROBO.SENS.02", 3], ["ROBO.SENS.05", 3], ["ROBO.CTRL.01", 3], ["ROBO.CTRL.05", 4], ["ROBO.STRAT.02", 3], ["PROG.COND.03", 3], ["COL.TEAM.01", 3], ["COL.COMM.03", 3]] as [string, Level][]) award(hamda, c, l, D(-rng.int(20, 90)), "p-sara", { note: "Verified at training" });
  for (const [c, l] of [["PROG.ALGO.02", 3], ["PROG.DBG.02", 3], ["COL.CIT.01", 3], ["DES.UX.01", 2], ["SCI.INQ.01", 3], ["ENG.DP.01", 2]] as [string, Level][]) award(hamda, c, l, D(-rng.int(30, 160)), c.startsWith("PROG") ? "p-daniel" : "p-sara", { note: "Verified in class and at training" });
  // Senior four: every qualifier requirement except ROBO.CTRL.01 (missing, essential) and ROBO.CTRL.05 (one level short)
  const gl: Record<string, number> = { "ROBO.BUILD.02": 2, "ROBO.SENS.02": 3, "ROBO.SENS.05": 2, "ROBO.STRAT.02": 2, "PROG.LOOP.02": 3, "PROG.COND.03": 2, "COL.TEAM.01": 2, "COL.COMM.03": 2 };
  for (const st of seniorFour) {
    for (const [c, l] of Object.entries(gl)) award(st, c, Math.min(4, l + rng.pick([0, 0, 1])) as Level, D(-rng.int(15, 120)), "p-sara", { note: "Verified at training" });
    award(st, "ROBO.CTRL.05", 2, D(-rng.int(20, 100)), "p-sara", { note: "Follows a line with a fixed gain; has not tuned it yet" });
  }
  // Yousef: plateau. Last verified award long ago, still attending and competing (beat 3)
  for (const c of ["ROBO.BUILD.02", "ROBO.SENS.02", "ROBO.CTRL.01", "COL.TEAM.01"]) award(yousef, c, 2, D(-rng.int(130, 170)), "p-sara", { note: "Verified at training" });
  // Aarav: Advanced on everything the Young Coders Cup asks for (beat 4)
  for (const c of DOMAIN_REQ.Coding) award(aarav, c, 4, D(-rng.int(10, 160)), "p-daniel", { note: "Exceeds the requirement in contest practice" });
  award(aarav, "PROG.COMP.01", 3, D(-30), "p-daniel", { note: "Solved 5 of 6 timed problems" });
  for (const [c, l] of [["AI.CONC.02", 3], ["AI.DATA.01", 2], ["DES.UX.01", 3], ["COL.COMM.05", 3]] as [string, Level][]) award(aarav, c, l, D(-rng.int(40, 170)), "p-daniel", { note: "Verified in class" });
  // a self-assessment waiting for a teacher's countersign (beat 8)
  award(aarav, "PROG.PRAC.02", 3, D(-3), "p-aarav", { source: "self", status: "proposed", note: "I use branches and pull requests for our team repo" });

  // ---------------------------------------------------------------- sessions and attendance
  const sessions: TrainingSession[] = [];
  const attendance: AttendanceRecord[] = [];
  const weak = members["sq-sci"][3];
  const plan: Record<string, { wd: number; start: string; end: string; where: string }> = {
    "sq-roboA": { wd: 2, start: "15:30", end: "17:00", where: "STEM Lab 2" },
    "sq-roboB": { wd: 3, start: "15:30", end: "17:00", where: "STEM Lab 2" },
    "sq-code": { wd: 1, start: "15:30", end: "16:45", where: "Computer lab 1" },
    "sq-ai": { wd: 4, start: "15:30", end: "17:00", where: "Computer lab 2" },
    "sq-sci": { wd: 3, start: "14:30", end: "16:00", where: "Science lab" },
  };
  for (const [sq, p] of Object.entries(plan)) {
    const disc = squads.find((s) => s.id === sq)!.discipline;
    for (let d = addDays(today, -84); d <= addDays(today, 14); d = addDays(d, 1)) {
      if (weekday(d) !== p.wd) continue;
      const sess: TrainingSession = { id: nid("ss"), squadId: sq, date: d, start: p.start, end: p.end, location: p.where, skillCodes: rng.sample(DOMAIN_REQ[disc], 2), createdBy: coachOf(sq) };
      sessions.push(sess);
      if (d >= today) continue; // today's register has not been taken yet; later sessions are only planned
      for (const st of members[sq]) {
        let status: AttendanceStatus;
        if (st.id === weak.id && d > D(-50)) status = rng.chance(0.7) ? "absent" : "present";
        else status = rng.choices(["present", "late", "absent", "excused"] as const, [85, 6, 5, 4]);
        attendance.push({ sessionId: sess.id, studentId: st.id, status });
      }
    }
  }

  // Robotics B (and Yousef) all have media consent, so the first alias a leader sees is the one a parent creates (P3).
  // The student without consent is the Science Fair member whose attendance has dropped, who shows up under an alias in reports.
  for (const st of members["sq-roboB"]) if (!consents.some((x) => x.studentId === st.id && x.purpose === "media")) consents.push({ id: nid("cn"), studentId: st.id, purpose: "media", decision: "granted", decidedOn: decided, method: "mis_import", version: 1, by: "School (MIS import)" });
  for (let i = consents.length - 1; i >= 0; i--) if (consents[i].studentId === weak.id && consents[i].purpose === "media") consents.splice(i, 1);

  // ---------------------------------------------------------------- results
  const results: Result[] = [];
  const mkResult = (editionId: string, squadId: string | undefined, entryName: string, studs: Student[], placement: number | null, field: number | null, by: string, o: { rubric?: Record<string, number>; awardTitle?: string; released?: boolean } = {}) => {
    const e = editions.find((x) => x.id === editionId)!;
    const idx = performanceIndex(placement, field, DEFAULT_SETTINGS.tierWeights[e.tier]);
    const r: Result = { id: nid("rs"), editionId, squadId, entryName, studentIds: studs.map((s) => s.id), placement, fieldSize: field, rubric: o.rubric ?? {}, awardTitle: o.awardTitle, index: idx.value, flags: idx.flags, releasedOn: o.released === false ? undefined : e.endsOn, recordedBy: by };
    results.push(r);
    return r;
  };
  const rPrev = mkResult("e-grc-prev", "sq-roboP", "Robotics 2025–26", members["sq-roboP"], 4, 28, "p-sara", { rubric: { robot_design: 3, programming: 2, strategy: 3, core_values: 4 }, awardTitle: "Core Values Award" });
  mkResult("e-grc-prev", undefined, "Robotics B entry", members["sq-roboB"].slice(2, 6), 17, 28, "p-sara", { rubric: { robot_design: 2, programming: 2, strategy: 2, core_values: 3 } });
  mkResult("e-grc-prev", undefined, "Falcon Juniors", members["sq-roboB"].slice(5, 9), 22, 28, "p-sara");
  const codeP = members["sq-codeP"];
  mkResult("e-ycc-prev", "sq-codeP", aarav.given, [aarav], 2, 40, "p-daniel", { awardTitle: "Silver medal" });
  [11, 25, 7, 18, 14, 33].forEach((pl, i) => mkResult("e-ycc-prev", "sq-codeP", codeP[(i + 1) % codeP.length].given, [codeP[(i + 1) % codeP.length]], pl, 40, "p-daniel"));
  // beat 9: no field size recorded, so it is flagged and left out of the performance index
  mkResult("e-ycc-prev", "sq-codeP", codeP[6 % codeP.length].given, [codeP[6 % codeP.length]], 25, null, "p-daniel");
  members["sq-sciP"].forEach((st, i) => mkResult("e-sci-prev", "sq-sciP", st.given, [st], [3, 9, 14, 6, 20, 11, 1, 27, 17][i % 9], 35, "p-priya", i === 6 ? { awardTitle: "Best in fair" } : {}));
  members["sq-code"].slice(4, 9).forEach((st, i) => mkResult("e-ycc-prev", undefined, st.given, [st], [9, 16, 21, 5, 30][i], 40, "p-daniel"));
  [...members["sq-ai"].slice(0, 2), ...members["sq-sci"].slice(1, 4)].forEach((st, i) => mkResult("e-sci-prev", undefined, st.given, [st], [8, 12, 4, 19, 13][i], 35, "p-priya"));
  const rScrimA = mkResult("e-scrim", "sq-roboA", "Robotics A (Senior)", members["sq-roboA"].slice(0, 4), 2, 6, "p-sara", { rubric: { robot_design: 3, programming: 4, strategy: 3, core_values: 3 }, released: false });
  const rScrimB = mkResult("e-scrim", "sq-roboB", "Robotics B (Junior)", [yousef, ...members["sq-roboB"].slice(2, 5)], 4, 6, "p-sara", { rubric: { robot_design: 2, programming: 2, strategy: 2, core_values: 3 }, released: false });

  // last season's rubric awards were confirmed; this season's scrimmage awards await a batch approval (beat 8)
  for (const st of members["sq-roboP"]) for (const [key, code] of [["robot_design", "ROBO.BUILD.02"], ["strategy", "ROBO.STRAT.02"], ["core_values", "COL.CIT.01"]] as const)
    award(st, code, 3, editions[0].endsOn, "p-sara", { source: "rubric", resultId: rPrev.id, criterion: key, note: `${key.replace("_", " ")} scored at ${editions[0].name}` });
  for (const [r, e] of [[rScrimA, editions[3]], [rScrimB, editions[3]]] as const) {
    for (const crit of rubric) {
      const sc = r.rubric[crit.key];
      if (sc === undefined || sc / crit.max < crit.threshold) continue;
      for (const sid of r.studentIds) {
        const st = students.find((s) => s.id === sid)!;
        award(st, crit.skillCode, crit.levelIfMet, e.endsOn, r.recordedBy, { source: "rubric", status: "proposed", resultId: r.id, criterion: crit.key, note: `${crit.label}: scored ${sc} of ${crit.max} at ${e.name}` });
      }
    }
  }

  // ---------------------------------------------------------------- kit
  const assets: Asset[] = [];
  for (let i = 1; i <= 8; i++) assets.push({ id: `as-robo${i}`, tag: `ROBO-KIT-${pad(i, 2)}`, name: `Robotics kit #${i}`, category: "Robotics kits", unitCost: 1850, purchasedOn: `${year0 - 2}-09-01`, serviceDueOn: D(rng.int(-20, 120)), condition: "good", consumable: false });
  for (let i = 1; i <= 6; i++) assets.push({ id: `as-lap${i}`, tag: `LAPTOP-${pad(i, 2)}`, name: `Team laptop #${i}`, category: "Laptops", unitCost: 3200, condition: "good", consumable: false });
  assets.push(
    { id: "as-sold", tag: "SOLDER-01", name: "Soldering station", category: "Fabrication", unitCost: 780, condition: "good", consumable: false },
    { id: "as-print", tag: "PRINT-3D-01", name: "3D printer", category: "Fabrication", unitCost: 4200, serviceDueOn: D(-5), condition: "fair", consumable: false },
    { id: "as-mat", tag: "FIELD-MAT-01", name: "Competition field mat and models", category: "Fields", unitCost: 950, condition: "good", consumable: false },
    { id: "as-cal", tag: "CALIPER-01", name: "Digital calipers", category: "Measurement", calibrationDueOn: D(30), condition: "good", consumable: false },
    { id: "as-batt", tag: "BATT-AA", name: "Rechargeable AA batteries", category: "Consumables", consumable: true, quantity: 18, reorderAt: 24, condition: "good" },
    { id: "as-fil", tag: "FIL-PLA", name: "PLA filament (1 kg)", category: "Consumables", consumable: true, quantity: 6, reorderAt: 4, unitCost: 95, condition: "good" },
  );
  const loans: Loan[] = assets.slice(0, 4).map((a, i) => ({ id: nid("ln"), assetId: a.id, editionId: "e-grc-prev", squadId: "sq-roboP", quantity: 1, issuedOn: editions[0].startsOn, dueBackOn: addDays(editions[0].endsOn, 1), returnedOn: addDays(editions[0].endsOn, 1), returnCondition: i === 2 ? "needs_repair" : "good", notes: i === 2 ? "Drive motor damaged in round 3" : undefined }));
  assets[2].condition = "needs_repair";
  loans.push({ id: nid("ln"), assetId: "as-robo1", editionId: "e-scrim", squadId: "sq-roboA", quantity: 1, issuedOn: editions[3].startsOn, dueBackOn: editions[3].endsOn });
  loans.push({ id: nid("ln"), assetId: "as-robo5", editionId: "e-scrim", squadId: "sq-roboB", quantity: 1, issuedOn: editions[3].startsOn, dueBackOn: addDays(editions[3].endsOn, 1), returnedOn: addDays(editions[3].endsOn, 1), returnCondition: "good" });
  loans.push({ id: nid("ln"), assetId: "as-lap2", editionId: "e-ycc-prev", squadId: "sq-codeP", quantity: 1, issuedOn: editions[1].startsOn, dueBackOn: editions[1].endsOn, returnedOn: editions[1].endsOn, returnCondition: "good" });
  const kitRequests: KitRequest[] = [{ id: nid("kr"), requestedBy: "p-sara", editionId: "e-grc-cur", text: "Two robotics kits and the field mat for the qualifier, collected the Friday before.", status: "open", on: D(-2) }];

  // ---------------------------------------------------------------- budget
  const bl = (id: string, seasonId: string, category: BudgetLine["category"], description: string, planned: number, o: Partial<BudgetLine> = {}): BudgetLine => ({ id, seasonId, category, description, planned, status: "approved", proposedBy: "p-omar", decidedBy: o.status && o.status !== "approved" ? undefined : "p-mariam", decidedOn: o.status && o.status !== "approved" ? undefined : D(-20), ...o });
  const budget: BudgetLine[] = [
    bl("b1", "se-prev", "entry_fee", "Team entry", 600, { editionId: "e-grc-prev", actual: 600, decidedOn: D(-360) }),
    bl("b2", "se-prev", "kit", "Robotics kits refresh", 14800, { actual: 14800, decidedOn: D(-380) }),
    bl("b3", "se-prev", "transport", "Coach hire, qualifier", 900, { editionId: "e-grc-prev", actual: 870, decidedOn: D(-340) }),
    bl("b4", "se-prev", "other", "Fair materials", 700, { editionId: "e-sci-prev", actual: 720, decidedOn: D(-285) }),
    bl("b5", "se-prev", "entry_fee", "Young Coders entries (6)", 600, { editionId: "e-ycc-prev", actual: 600, decidedOn: D(-305) }),
    bl("b6", "se-cur", "entry_fee", "Two team entries", 1300, { editionId: "e-grc-cur", actual: 1300, decidedOn: D(-20) }),
    bl("b7", "se-cur", "transport", "Coach hire, return", 1200, { editionId: "e-grc-cur", actual: 1380, decidedOn: D(-20), note: "Fuel surcharge added by the coach company." }),
    bl("b8", "se-cur", "cover", "Cover for two staff (Friday)", 800, { editionId: "e-grc-cur", decidedOn: D(-18) }),
    bl("b9", "se-cur", "entry_fee", "Young Coders entries (6)", 720, { editionId: "e-ycc-cur", actual: 720, decidedOn: D(-15) }),
    bl("b10", "se-cur", "kit", "Team laptops, three replacements", 9600, { actual: 9600, decidedOn: D(-95) }),
    bl("b11", "se-cur", "kit", "Robot spare parts", 900, { actual: 640, decidedOn: D(-40) }),
    bl("b12", "se-cur", "other", "3D printer service", 450, { actual: 450, decidedOn: D(-30) }),
    bl("b13", "se-cur", "kit", "Vision sensors for AI Lab (x6)", 4500, { status: "proposed", proposedBy: "p-omar" }),
    bl("b14", "se-cur", "accommodation", "Doha hotel, 3 nights (6 students, 2 staff)", 9600, { status: "proposed", editionId: "e-eng-cur", proposedBy: "p-omar" }),
    bl("b15", "se-cur", "other", "Team polo shirts", 1100, { status: "rejected", decidedBy: "p-mariam", decidedOn: D(-35), note: "Not this term. Revisit after the qualifier." }),
  ];

  // ---------------------------------------------------------------- consent requests and records (beats 10, 11)
  const consentRequests: ConsentRequest[] = [{ id: nid("cr"), studentId: "st-hamda", guardianId: "g-falasi", purpose: "travel", editionId: "e-grc-final", askedOn: D(-2), status: "open", fee: 900 }];

  // ---------------------------------------------------------------- templates
  const templates: Template[] = TEMPLATES.map((t) => ({ ...t, id: `tp-${t.key}`, version: 1, status: "approved", approvedBy: "p-omar" }));
  const lg = templates.find((t) => t.key === "event_logistics")!;
  templates.push({ ...lg, id: "tp-event_logistics-v2", version: 2, status: "draft", approvedBy: undefined, bodyEn: lg.bodyEn.replace("Please bring:", "Please arrive 10 minutes before the meeting time and bring:"), draftNote: "Asks families to arrive ten minutes early. Written by Sara after the scrimmage." });

  // ---------------------------------------------------------------- messages and delivery logs
  const messages: Message[] = [];
  const deliveries: Delivery[] = [];
  const school = SCHOOL.name;
  const portal = "https://falconheights.example/family";
  const tplBy = (k: string) => templates.find((t) => t.key === k && t.status === "approved")!;
  const guardiansOf = (studs: Student[]) => {
    const m = new Map<string, Student[]>();
    for (const s of studs) for (const gid of s.guardianIds) m.set(gid, [...(m.get(gid) ?? []), s]);
    return m;
  };
  const mkDelivery = (msgId: string, gid: string, studs: Student[], tplKey: string, vars: Record<string, string>, o: Partial<Delivery>): Delivery => {
    const g = guardians.find((x) => x.id === gid)!;
    const t = tplBy(tplKey);
    const ed = editions.find((e) => e.name === vars.edition_name);
    const sqn = squads.find((q) => q.name === vars.squad_name);
    const mk = (lang: "en" | "ar") => {
      const v = msgVars({ lang, guardian: g, students: studs, edition: ed, squad: sqn, school: SCHOOL, extra: vars });
      const subj = renderTemplate(lang === "ar" ? t.subjectAr : t.subjectEn, v), body = renderTemplate(lang === "ar" ? t.bodyAr : t.bodyEn, v);
      return lang === "ar" ? { subject: isolateLatin(subj), body: isolateLatin(body) } : { subject: subj, body };
    };
    const mine = mk(g.lang), alt = mk(g.lang === "ar" ? "en" : "ar");
    const d: Delivery = { id: nid("dl"), messageId: msgId, guardianId: gid, studentIds: studs.map((s) => s.id), lang: g.lang, planned: g.channel, attempts: [], status: "pending", subject: mine.subject, body: mine.body, subjectAlt: alt.subject, bodyAlt: alt.body, ...o };
    deliveries.push(d);
    return d;
  };
  // M1: last season's logistics, all delivered
  const m1: Message = { id: "m1", type: "logistics", title: `Logistics: ${editions[0].name}`, status: "completed", createdBy: "p-sara", createdOn: iso(addDays(editions[0].startsOn, -6), "10:00"), editionId: "e-grc-prev", squadIds: ["sq-roboP"], studentIds: members["sq-roboP"].map((s) => s.id), variables: { meet_time: "06:45", pickup_time: "17:30", kit_list: "Lunch, water, school PE kit" }, releasedBy: "p-omar", releasedOn: iso(addDays(editions[0].startsOn, -5), "09:00") };
  messages.push(m1);
  for (const [gid, studs] of guardiansOf(members["sq-roboP"])) {
    const at = m1.releasedOn!;
    mkDelivery(m1.id, gid, studs, "event_logistics", { edition_name: editions[0].name, ...m1.variables }, { used: "email", attempts: ["email"], status: "read", sentAt: at, deliveredAt: at, openedAt: at });
  }
  // M2: celebration to Robotics A families, with the mix of outcomes the delivery log has to explain (beat 10)
  const m2: Message = { id: "m2", type: "celebration", title: "Celebration: Robotics A, silver at the scrimmage", status: "completed", createdBy: "p-sara", createdOn: iso(D(-3), "16:10"), editionId: "e-scrim", squadIds: ["sq-roboA"], studentIds: members["sq-roboA"].map((s) => s.id), variables: { celebration_note: "Robotics A finished second of six at the GRC Practice Scrimmage, with the top programming score of the day.", celebration_note_ar: "حلّ فريق الروبوتات (أ) ثانيًا من بين ستة فرق في تجربة تحدّي الخليج للروبوتات، وحقّق أعلى درجة برمجة في اليوم." }, releasedBy: "p-omar", releasedOn: iso(D(-2), "08:05") };
  messages.push(m2);
  const m2g = [...guardiansOf(members["sq-roboA"]).entries()];
  const outcomes: Partial<Delivery>[] = [
    { used: "whatsapp", attempts: ["whatsapp"], status: "read", sentAt: iso(D(-2), "08:06"), deliveredAt: iso(D(-2), "08:06"), openedAt: iso(D(-2), "09:40") },
    { used: "email", attempts: ["whatsapp", "email"], status: "delivered", sentAt: iso(D(-2), "08:06"), deliveredAt: iso(D(-2), "08:07"), error: "WhatsApp: number is not on WhatsApp. Sent by email instead." },
    { used: "whatsapp", attempts: ["whatsapp"], status: "delivered", sentAt: iso(D(-2), "08:06"), deliveredAt: iso(D(-2), "08:06") },
    { used: "email", attempts: ["email"], status: "read", sentAt: iso(D(-2), "08:06"), deliveredAt: iso(D(-2), "08:06"), openedAt: iso(D(-1), "19:12") },
    { attempts: [], status: "blocked_opt_out", error: "This family has stopped celebration messages." },
    { attempts: [], status: "blocked_consent", error: "A guardian withdrew programme-message consent after this message was scheduled." },
    { used: "whatsapp", attempts: ["whatsapp"], status: "read", sentAt: iso(D(-2), "08:06"), deliveredAt: iso(D(-2), "08:06"), openedAt: iso(D(-2), "12:30") },
    { attempts: ["email"], status: "failed", error: "Email address not found." },
    { used: "email", attempts: ["email"], status: "delivered", sentAt: iso(D(-2), "08:06"), deliveredAt: iso(D(-2), "08:08") },
  ];
  m2g.forEach(([gid, studs], i) => {
    const g = guardians.find((x) => x.id === gid)!;
    const o = gid === "g-falasi" ? outcomes[2] : outcomes[i % outcomes.length];
    const d = mkDelivery(m2.id, gid, studs, "celebration", m2.variables, o);
    if (d.status === "blocked_opt_out" && !g.optOuts.includes("celebration")) g.optOuts.push("celebration");
    if (d.status === "blocked_consent") consents.push({ id: nid("cn"), studentId: studs[0].id, guardianId: gid, purpose: "communications", decision: "granted", decidedOn: iso(`${year0}-08-28`, "09:00"), withdrawnOn: iso(D(-2), "07:20"), method: "parent_portal" });
  });
  // M5: the Robotics B scrimmage result, to Robotics B families (Saeed's family has not opened it yet)
  const m5: Message = { id: "m5", type: "result_notification", title: "Result: GRC Practice Scrimmage, Robotics B", status: "completed", createdBy: "p-sara", createdOn: iso(D(-4), "15:00"), editionId: "e-scrim", squadIds: ["sq-roboB"], studentIds: members["sq-roboB"].map((s) => s.id), variables: {}, releasedBy: "p-omar", releasedOn: iso(D(-3), "08:10") };
  messages.push(m5);
  for (const [gid, studs] of guardiansOf(members["sq-roboB"])) {
    const g = guardians.find((x) => x.id === gid)!;
    const vars = { edition_name: editions[3].name, result_summary: g.lang === "ar" ? "حلّت في المركز الرابع من بين ستة فرق" : "placed 4th of 6 teams", team_members: "" };
    const unread = gid === "g-falasi";
    const readNow = rng.chance(0.6);
    mkDelivery(m5.id, gid, studs, "result_notification", vars, { used: g.channel === "in_app" ? "email" : g.channel, attempts: [g.channel === "in_app" ? "email" : g.channel], status: unread ? "delivered" : readNow ? "read" : "delivered", sentAt: iso(D(-3), "08:11"), deliveredAt: iso(D(-3), "08:11"), openedAt: unread || !readNow ? undefined : iso(D(-3), "17:45") });
  }
  // M6 and M7: two more recent messages to one Robotics A family, so it has hit the weekly cap of three (beat 10, A1)
  const capRow = m2g.find(([gid]) => gid !== "g-falasi")!;
  const capG = capRow[0];
  for (const [mid, title, days] of [["m6", "Reminder: kit return after the scrimmage", -1], ["m7", "Logistics: scrimmage arrangements", -5]] as const) {
    messages.push({ id: mid, type: "logistics", title, status: "completed", createdBy: "p-sara", createdOn: iso(D(days - 1), "15:00"), squadIds: ["sq-roboA"], studentIds: capRow[1].map((s) => s.id), variables: { meet_time: "07:30", pickup_time: "16:30", kit_list: "School PE kit" }, releasedBy: "p-omar", releasedOn: iso(D(days), "08:10") });
    mkDelivery(mid, capG, capRow[1], "event_logistics", { edition_name: editions[3].name, meet_time: "07:30", pickup_time: "16:30", kit_list: "School PE kit" }, { used: "email", attempts: ["email"], status: "read", sentAt: iso(D(days), "08:11"), deliveredAt: iso(D(days), "08:11"), openedAt: iso(D(days), "12:00") });
  }
  // a Robotics B family with no contact on file, and one that has stopped logistics messages (A1 preview)
  const b = [...guardiansOf(members["sq-roboB"]).entries()].filter(([gid]) => gid !== "g-falasi");
  const noContact = guardians.find((g) => g.id === b[1][0])!;
  noContact.email = ""; noContact.phone = ""; noContact.whatsapp = undefined; noContact.channel = "email";
  const ndl = deliveries.find((x) => x.messageId === "m5" && x.guardianId === noContact.id);
  if (ndl) { ndl.status = "no_contact"; ndl.used = undefined; ndl.attempts = []; ndl.sentAt = ndl.deliveredAt = ndl.openedAt = undefined; ndl.error = "No contact on file."; }
  guardians.find((g) => g.id === b[2][0])!.optOuts.push("logistics");
  for (const g of guardians) if (["g-falasi", "g-priya", "g-garcia"].includes(g.id)) g.portal = true;
  // M3: Sara's logistics draft for the qualifier, waiting for an approver (scenario A1)
  const m3: Message = { id: "m3", type: "logistics", title: `Logistics: ${editions[4].name}`, status: "draft", createdBy: "p-sara", createdOn: iso(D(-1), "15:45"), editionId: "e-grc-cur", squadIds: ["sq-roboA", "sq-roboB"], studentIds: [...members["sq-roboA"], ...members["sq-roboB"]].map((s) => s.id), variables: { meet_time: "06:45", pickup_time: "17:30", kit_list: "Lunch, water, school PE kit, closed shoes" } };
  messages.push(m3);
  // M4: an attendance concern. It can never be sent by the platform: it becomes a personal handoff (beat 5)
  const m4: Message = { id: "m4", type: "attendance_concern", title: `Attendance: ${weak.given} ${weak.family}, Science Fair Team`, status: "manual_handoff", createdBy: "p-priya", createdOn: iso(D(-4), "13:20"), squadIds: ["sq-sci"], studentIds: [weak.id], variables: {}, reason: "Attendance concern. Prepared here, to be sent personally." };
  messages.push(m4);
  mkDelivery(m4.id, weak.guardianIds[0], [weak], "attendance_concern", { squad_name: "Science Fair Team" }, { attempts: [], status: "pending" });

  // ---------------------------------------------------------------- goals
  const goals: Goal[] = [
    { id: nid("gl"), studentId: "st-hamda", skillCode: "ROBO.CTRL.02", targetLevel: 3, targetDate: D(120), status: "open", setBy: "p-sara" },
    { id: nid("gl"), studentId: "st-yousef", skillCode: "ROBO.CTRL.05", targetLevel: 3, targetDate: D(90), status: "open", setBy: "p-sara" },
    { id: nid("gl"), studentId: "st-aarav", skillCode: "AI.ML.01", targetLevel: 3, targetDate: D(100), status: "open", setBy: "p-daniel" },
    { id: nid("gl"), studentId: "st-aarav", skillCode: "PROG.COMP.01", targetLevel: 4, targetDate: D(60), status: "open", setBy: "p-daniel" },
  ];

  // ---------------------------------------------------------------- assemble
  const data: Dataset = {
    school: SCHOOL, settings: structuredClone(DEFAULT_SETTINGS), skills, people, students, guardians, seasons, examWindows, competitions, editions, requirements, squads, memberships, targets, awards, sessions, attendance, results,
    assets, loans, kitRequests, budget, templates, messages, deliveries, consents, consentRequests, flags: [], notes: [], goals,
  };
  syncFlags(data, today, () => nid("fl"));
  const participants = new Set(memberships.filter((m) => squads.find((s) => s.id === m.squadId)?.seasonId === "se-cur").map((m) => m.studentId));
  for (const s of students) if (participants.has(s.id)) for (const n of generateNotes(data, s, today, () => nid("pn"))) {
    if (s.id === hamda.id) { n.status = "approved"; n.reviewedBy = "p-sara"; data.notes.push(n); }
    else if (n.rule !== "attendance_strong" && data.notes.filter((x) => x.status === "draft").length < 26) data.notes.push(n);
  }

  // ---------------------------------------------------------------- earlier activity (about forty entries)
  const nameOf = (id: string) => people.find((p) => p.id === id)!.name;
  const act: [number, string, string, string, string?][] = [
    [-26, "p-sara", "Verified skill", "Hamda Al Falasi", "Nested loops, level 2"], [-24, "p-omar", "Approved template", "Event logistics, version 1"], [-23, "p-mariam", "Approved budget line", "Team laptops, three replacements"],
    [-22, "p-sara", "Recorded attendance", "Robotics A, 24 Nov"], [-21, "p-daniel", "Verified skill", "Aarav Sharma", "Binary search, level 4"], [-20, "p-mariam", "Approved budget line", "Two team entries"],
    [-19, "p-omar", "Added edition", "Gulf Robotics Challenge 2026, Emirate Qualifier"], [-18, "p-priya", "Recorded attendance", "Science Fair Team, 25 Nov"], [-17, "p-sara", "Viewed student record", "Yousef Al Mansoori"],
    [-16, "p-daniel", "Recorded attendance", "Code Club, 30 Nov"], [-15, "p-mariam", "Approved budget line", "Young Coders entries (6)"], [-14, "p-sara", "Recorded attendance", "Robotics B, 2 Dec"],
    [-13, "p-omar", "Imported students", "Autumn roll update", "3 new, 5 updated"], [-12, "p-sara", "Verified skill", "Hamda Al Falasi", "Nested loops, level 3"], [-11, "p-daniel", "Recorded attendance", "AI Lab, 3 Dec"],
    [-10, "p-sara", "Recorded result", "GRC Practice Scrimmage 2026", "Robotics A, 2 of 6"], [-10, "p-sara", "Recorded result", "GRC Practice Scrimmage 2026", "Robotics B, 4 of 6"], [-9, "p-omar", "Issued kit", "Robotics kit #1 to Robotics A"],
    [-8, "p-priya", "Viewed student record", "Rohan Nair"], [-8, "p-sara", "Recorded attendance", "Robotics A, 8 Dec"], [-7, "p-daniel", "Viewed student record", "Aarav Sharma"], [-6, "p-sara", "Verified skill", "Hamda Al Falasi", "Nested loops, level 3 again"],
    [-6, "p-omar", "Returned kit", "Robotics kit #5", "Good condition"], [-5, "p-mariam", "Viewed report", "Season review (draft)"], [-5, "p-daniel", "Recorded attendance", "Code Club, 10 Dec"],
    [-4, "p-priya", "Drafted message", "Attendance concern, Science Fair Team"], [-4, "p-omar", "Opened parent consent record", "Hamda Al Falasi"], [-3, "p-sara", "Drafted message", "Celebration: Robotics A"],
    [-3, "p-daniel", "Approved progress note", "Aarav Sharma"], [-3, "p-sara", "Recorded attendance", "Robotics B, 9 Dec"], [-2, "p-omar", "Released message", "Celebration: Robotics A, silver at the scrimmage", "9 families"],
    [-2, "p-mariam", "Rejected budget line", "Team polo shirts"], [-2, "p-omar", "Asked parent for consent", "Hamda Al Falasi", "Travel to the National Final"], [-2, "p-sara", "Requested kit", "Gulf Robotics Challenge qualifier"],
    [-1, "p-sara", "Drafted message", "Logistics: Gulf Robotics Challenge qualifier"], [-1, "p-daniel", "Viewed student record", "Yousef Al Mansoori"], [-1, "p-priya", "Recorded attendance", "Science Fair Team, 9 Dec"],
    [-1, "p-omar", "Viewed delivery log", "Celebration: Robotics A"], [-1, "p-mariam", "Viewed dashboard", "Six numbers"],
  ];
  const activity: ActivityEntry[] = act.map(([d, who, action, subject, detail], i) => ({ id: `ac${i + 1}`, at: iso(D(d), `${pad(8 + (i % 9), 2)}:${pad((i * 13) % 60, 2)}`), actorId: who, actorName: nameOf(who), action, subject, detail }));

  void year;
  return {
    v: SEED_VERSION,
    data,
    activity,
    outbox: [],
    ui: { personId: "p-sara", lang: "en", ticks: {}, noSignal: false },
    seq: seq + 1000,
    queue: [],
    ledger: [],
  };
}
