/** Import (dry run and apply), subject access export and activity areas. Pure functions over the state. */
import type { Dataset, Guardian, Person, State, Student } from "../types";
import { parseCsv } from "../seed/taxonomy";
import { toCsv } from "../ui/download";
import { Namer, aliasOf, hasMediaConsent } from "./consent";
import { pushActivity } from "./writes";

export const FIELDS = ["school_id", "given_name", "family_name", "full_name_ar", "year_group", "gender", "date_of_birth", "guardian_name", "guardian_email", "guardian_phone", "guardian_language", "guardian_channel"] as const;
export type Field = (typeof FIELDS)[number];
export const FIELD_LABEL: Record<Field, string> = { school_id: "School ID", given_name: "First name", family_name: "Family name", full_name_ar: "Name in Arabic", year_group: "Year group", gender: "Gender", date_of_birth: "Date of birth", guardian_name: "Guardian name", guardian_email: "Guardian email", guardian_phone: "Guardian phone", guardian_language: "Guardian language", guardian_channel: "Preferred contact" };
const ALIAS: Record<string, Field> = { student_id: "school_id", id: "school_id", school_id: "school_id", first_name: "given_name", given_name: "given_name", last_name: "family_name", family_name: "family_name", surname: "family_name", name_ar: "full_name_ar", full_name_ar: "full_name_ar", year_group: "year_group", year: "year_group", sex: "gender", gender: "gender", dob: "date_of_birth", date_of_birth: "date_of_birth", parent_name: "guardian_name", guardian_name: "guardian_name", parent_email: "guardian_email", guardian_email: "guardian_email", parent_phone: "guardian_phone", guardian_phone: "guardian_phone", parent_language: "guardian_language", guardian_language: "guardian_language", parent_channel: "guardian_channel", guardian_channel: "guardian_channel" };
export const autoMap = (headers: string[]): (Field | "")[] => headers.map((h) => ALIAS[h.trim().toLowerCase().replace(/[^a-z_]/g, "")] ?? "");
export const parseFile = (text: string) => { const rows = parseCsv(text.replace(/^﻿/, "")); return { headers: rows[0] ?? [], rows: rows.slice(1) }; };

/** The built-in sample: this school's own roll with a few deliberate differences and three deliberate errors. */
export function sampleCsv(d: Dataset): string {
  const active = d.students.filter((s) => s.status === "active");
  const programme = new Set(d.memberships.map((m) => m.studentId));
  const leavers = new Set(active.filter((s) => !programme.has(s.id)).slice(3, 7).map((s) => s.id));
  const g1 = (s: Student) => d.guardians.find((g) => g.id === s.guardianIds[0])!;
  const row = (s: Student, o: Partial<Record<string, string>> = {}) => { const g = g1(s); return [o.id ?? s.misId, s.given, s.family, s.nameAr ?? "", String(s.year), s.gender, o.dob ?? s.dob, g.name, o.email ?? g.email, o.phone ?? g.phone, g.lang, g.channel]; };
  const out: string[][] = [];
  const pool = active.filter((s) => !leavers.has(s.id));
  pool.forEach((s, i) => {
    if (i === 40) out.push(row(s, { email: "updated.contact@family.example" }));
    else if (i === 55) out.push(row(s, { phone: "+971501112233" }));
    else if (i === 70) out.push(row(s, { email: "new.address@family.example", phone: "+971504445566" }));
    else if (i === 90) out.push(row(s, { dob: "2011-09-02" }));
    else if (i === 100) out.push(row(s, { dob: "2010-03-14" }));
    else out.push(row(s));
  });
  for (let i = 0; i < 3; i++) out.push([`S0${900 + i}`, ["Maryam", "Jasim", "Lina"][i], ["Al Dhaheri", "Al Hammadi", "Moreau"][i], "", String(7 + i), i === 1 ? "M" : "F", `2013-0${i + 2}-1${i}`, ["Sultan Al Dhaheri", "Noura Al Hammadi", "Claire Moreau"][i], `new${i + 1}@family.example`, `+97150000000${i}`, i === 2 ? "en" : "ar", "email"]);
  // three deliberate errors
  const base = pool[10];
  out.push(row(pool[11], { id: base.misId }));              // duplicate school ID
  out.push([...row(pool[12], { id: "S0950" })].map((v, i) => (i === 4 ? "14" : v)));   // unknown year group
  out.push([...row(pool[13], { id: "S0951" })].map((v, i) => (i === 6 ? "31/02/2010" : v))); // not a real date
  return toCsv([["student_id", "first_name", "last_name", "name_ar", "Class", "sex", "DOB", "parent_name", "parent_email", "parent_phone", "parent_language", "parent_channel"], ...out]);
}

export interface ImportRow { n: number; id: string; v: Record<Field, string> }
export interface ImportResult { errors: { row: number; id: string; reason: string }[]; news: ImportRow[]; updated: { row: ImportRow; what: string[] }[]; guardian: { row: ImportRow; what: string[] }[]; leavers: Student[]; ok: ImportRow[]; total: number }
const realDate = (t: string) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t)) && new Date(t + "T00:00:00Z").toISOString().slice(0, 10) === t;
export function dryRun(d: Dataset, rows: string[][], map: (Field | "")[]): ImportResult {
  const at = (r: string[], f: Field) => { const i = map.indexOf(f); return i < 0 ? "" : (r[i] ?? "").trim(); };
  const res: ImportResult = { errors: [], news: [], updated: [], guardian: [], leavers: [], ok: [], total: rows.length };
  const seen = new Map<string, number>();
  rows.forEach((r, k) => {
    const n = k + 2; // the header is row 1
    const v = Object.fromEntries(FIELDS.map((f) => [f, at(r, f)])) as Record<Field, string>;
    const err = (reason: string) => res.errors.push({ row: n, id: v.school_id, reason: `Row ${n}: ${reason}` });
    if (!v.school_id) return err("there is no school ID, so it cannot be matched. People are matched on school ID, never on name.");
    if (seen.has(v.school_id)) return err(`school ID ${v.school_id} is also on row ${seen.get(v.school_id)}, so one of them is wrong.`);
    seen.set(v.school_id, n);
    if (!v.given_name || !v.family_name) return err("the first name or family name is missing.");
    const y = Number(v.year_group);
    if (!Number.isInteger(y) || y < 6 || y > 13) return err(`year group “${v.year_group}” is not one of the school's year groups (6 to 13).`);
    if (v.date_of_birth && !realDate(v.date_of_birth)) return err(`date of birth “${v.date_of_birth}” is not a real date. Use YYYY-MM-DD.`);
    if (v.gender && !["F", "M"].includes(v.gender)) return err(`gender “${v.gender}” should be F or M.`);
    res.ok.push({ n, id: v.school_id, v });
  });
  const byId = new Map(d.students.map((s) => [s.misId, s]));
  for (const row of res.ok) {
    const s = byId.get(row.id);
    if (!s) { res.news.push(row); continue; }
    const diff: string[] = [];
    if (s.given !== row.v.given_name) diff.push("first name"); if (s.family !== row.v.family_name) diff.push("family name");
    if ((s.nameAr ?? "") !== row.v.full_name_ar) diff.push("Arabic name"); if (String(s.year) !== row.v.year_group) diff.push("year group"); if (row.v.date_of_birth && s.dob !== row.v.date_of_birth) diff.push("date of birth");
    if (diff.length) res.updated.push({ row, what: diff });
    const g = d.guardians.find((x) => x.id === s.guardianIds[0]);
    const gd: string[] = [];
    if (g) { if (row.v.guardian_email && g.email !== row.v.guardian_email) gd.push("email"); if (row.v.guardian_phone && g.phone !== row.v.guardian_phone) gd.push("phone"); if (row.v.guardian_name && g.name !== row.v.guardian_name) gd.push("name"); }
    if (gd.length) res.guardian.push({ row, what: gd });
  }
  const inFile = new Set(rows.map((r) => at(r, "school_id")));
  res.leavers = d.students.filter((s) => s.status === "active" && !inFile.has(s.misId));
  return res;
}
export function applyImport(s: State, actor: Person, r: ImportResult, file: string, at: string): { added: number; updated: number; guardians: number; left: number; skipped: number } {
  const d = s.data;
  let added = 0;
  for (const row of r.news) {
    const g: Guardian = { id: `g-i${++s.seq}`, name: row.v.guardian_name || "Guardian", email: row.v.guardian_email, phone: row.v.guardian_phone, lang: row.v.guardian_language === "ar" ? "ar" : "en", channel: (["whatsapp", "email", "in_app"].includes(row.v.guardian_channel) ? row.v.guardian_channel : "email") as Guardian["channel"], relationship: "parent", optOuts: [] };
    d.guardians.push(g);
    d.students.push({ id: `st-i${++s.seq}`, misId: row.id, given: row.v.given_name, family: row.v.family_name, nameAr: row.v.full_name_ar || undefined, year: Number(row.v.year_group), gender: row.v.gender === "M" ? "M" : "F", dob: row.v.date_of_birth || "2012-01-01", house: "Falcon", enrolledOn: at.slice(0, 10), guardianIds: [g.id], status: "active" });
    added++;
  }
  for (const u of r.updated) { const st = d.students.find((x) => x.misId === u.row.id)!; st.given = u.row.v.given_name; st.family = u.row.v.family_name; st.nameAr = u.row.v.full_name_ar || undefined; st.year = Number(u.row.v.year_group); if (u.row.v.date_of_birth) st.dob = u.row.v.date_of_birth; }
  for (const u of r.guardian) { const st = d.students.find((x) => x.misId === u.row.id)!; const g = d.guardians.find((x) => x.id === st.guardianIds[0])!; if (u.row.v.guardian_email) g.email = u.row.v.guardian_email; if (u.row.v.guardian_phone) g.phone = u.row.v.guardian_phone; if (u.row.v.guardian_name) g.name = u.row.v.guardian_name; }
  for (const l of r.leavers) { l.status = "left"; for (const m of d.memberships) if (m.studentId === l.id) m.status = "withdrawn"; }
  const out = { added, updated: r.updated.length, guardians: r.guardian.length, left: r.leavers.length, skipped: r.errors.length };
  pushActivity(s, at, actor, "Imported students", file, `${added} new, ${out.updated} updated, ${out.guardians} guardian changes, ${out.left} leavers, ${out.skipped} rows skipped with errors`);
  return out;
}

// ---------------------------------------------------------------- subject access export
export function buildSar(s: State, actor: Person, studentId: string, at: string) {
  const t0 = typeof performance !== "undefined" ? performance.now() : 0;
  const d = s.data;
  const st = d.students.find((x) => x.id === studentId)!;
  const alias = actor.role === "leader" && !hasMediaConsent(d, st);
  const nm = new Namer(d, new Set(alias ? [] : [studentId]));
  const red = (t: string) => (alias ? nm.redact(t) : t);
  const gs = d.guardians.filter((g) => st.guardianIds.includes(g.id));
  const data = {
    subjectAccessExport: { school: d.school.name, generatedBy: actor.name, generatedAt: at, pseudonymised: alias, note: alias ? `This student has no media consent, so for this requester the name appears as “${aliasOf(st.id)}” and name-like details are left out.` : "Everything held about this student, as recorded in the working model." },
    student: alias ? { alias: aliasOf(st.id), year: st.year, gender: st.gender, enrolledOn: st.enrolledOn, status: st.status } : { schoolId: st.misId, givenName: st.given, familyName: st.family, nameAr: st.nameAr, year: st.year, gender: st.gender, dateOfBirth: st.dob, house: st.house, enrolledOn: st.enrolledOn, status: st.status },
    guardians: alias ? gs.map((g) => ({ relationship: g.relationship, language: g.lang, channel: g.channel })) : gs.map((g) => ({ name: g.name, relationship: g.relationship, email: g.email, phone: g.phone, whatsapp: g.whatsapp, language: g.lang, channel: g.channel, optedOut: g.optOuts })),
    squads: d.memberships.filter((m) => m.studentId === studentId).map((m) => ({ squad: d.squads.find((q) => q.id === m.squadId)?.name, role: m.role, joinedOn: m.joinedOn, status: m.status })),
    skillAwards: d.awards.filter((a) => a.studentId === studentId).map((a) => ({ skill: a.skillCode, level: a.level, on: a.on, source: a.source, status: a.status, verifiedBy: d.people.find((p) => p.id === a.verifiedBy)?.name, note: red(a.note ?? "") })),
    attendance: d.attendance.filter((a) => a.studentId === studentId).map((a) => { const x = d.sessions.find((q) => q.id === a.sessionId); return { date: x?.date, squad: d.squads.find((q) => q.id === x?.squadId)?.name, status: a.status }; }),
    results: d.results.filter((r) => r.studentIds.includes(studentId)).map((r) => ({ event: d.editions.find((e) => e.id === r.editionId)?.name, placement: r.placement, fieldSize: r.fieldSize, index: r.index, award: r.awardTitle })),
    goals: d.goals.filter((g) => g.studentId === studentId), flags: d.flags.filter((f) => f.studentId === studentId).map((f) => ({ kind: f.kind, rule: f.rule, raisedOn: f.raisedOn, resolvedOn: f.resolvedOn, note: red(f.note ?? "") })),
    progressNotes: d.notes.filter((n) => n.studentId === studentId).map((n) => ({ period: n.period, status: n.status, textEn: red(n.textEn), textAr: alias ? "" : n.textAr })),
    consents: d.consents.filter((c) => c.studentId === studentId).map((c) => (alias ? { purpose: c.purpose, decision: c.decision, decidedOn: c.decidedOn, withdrawnOn: c.withdrawnOn, method: c.method, version: c.version } : c)), consentRequests: d.consentRequests.filter((c) => c.studentId === studentId).map((c) => (alias ? { purpose: c.purpose, askedOn: c.askedOn, status: c.status } : c)),
    messages: d.deliveries.filter((x) => x.studentIds.includes(studentId)).map((x) => ({ message: d.messages.find((m) => m.id === x.messageId)?.title, status: x.status, sentAt: x.sentAt })),
    activityLog: s.activity.filter((a) => (a.subject + (a.detail ?? "")).includes(st.family) && (a.subject + (a.detail ?? "")).includes(st.given)).map((a) => ({ at: a.at, by: alias && !["teacher", "admin", "leader"].includes(s.data.people.find((p) => p.id === a.actorId)?.role ?? "") ? "A parent or guardian" : a.actorName, action: a.action, subject: red(a.subject), detail: alias ? nm.redact(a.detail ?? "") : a.detail })),
    tookMilliseconds: 0,
  };
  data.tookMilliseconds = Math.max(1, Math.round((typeof performance !== "undefined" ? performance.now() : 0) - t0));
  return data;
}

export const AREAS = ["Attendance", "Skills", "Results", "Squads and students", "Messages", "Consent", "Competitions", "Equipment", "Budget", "Import", "Settings and users", "Viewing records"] as const;
export function areaOf(action: string): (typeof AREAS)[number] {
  const a = action.toLowerCase();
  if (/viewed|opened a message|checked students/.test(a)) return "Viewing records";
  if (/attendance/.test(a)) return "Attendance";
  if (/skill|goal|progress note|approved skills|rejected skills|verified/.test(a)) return "Skills";
  if (/result/.test(a)) return "Results";
  if (/message|template|emergency|released|drafted/.test(a)) return "Messages";
  if (/consent/.test(a)) return "Consent";
  if (/competition|edition|event|requirement|squad in an event/.test(a)) return "Competitions";
  if (/kit|loan|equipment|asset/.test(a)) return "Equipment";
  if (/budget|spend/.test(a)) return "Budget";
  if (/import/.test(a)) return "Import";
  if (/setting|role|contact|preference/.test(a)) return "Settings and users";
  return "Squads and students";
}

// ---------------------------------------------------------------- equipment
import { addDays, daysBetween, overlaps } from "./dates";
import type { Asset, BudgetLine, Loan, Role, Settings } from "../types";
import { MIN_BASE_FOR_PERCENT, MIN_BASE_FOR_CELL } from "./suppression";

export interface EqFlag { assetId: string; kind: "service" | "calibration" | "reorder" | "repair" | "overdue"; text: string; tone: "warn" | "bad" }
export function equipmentFlags(d: Dataset, today: string): EqFlag[] {
  const out: EqFlag[] = [];
  for (const a of d.assets) {
    if (a.condition === "needs_repair") out.push({ assetId: a.id, kind: "repair", tone: "bad", text: `${a.name} needs repair and cannot be issued until it is fixed.` });
    if (a.serviceDueOn && daysBetween(today, a.serviceDueOn) <= 30) out.push({ assetId: a.id, kind: "service", tone: daysBetween(today, a.serviceDueOn) < 0 ? "bad" : "warn", text: `${a.name}: service ${daysBetween(today, a.serviceDueOn) < 0 ? `was due ${-daysBetween(today, a.serviceDueOn)} days ago` : `due in ${daysBetween(today, a.serviceDueOn)} days`}.` });
    if (a.calibrationDueOn && daysBetween(today, a.calibrationDueOn) <= 30) out.push({ assetId: a.id, kind: "calibration", tone: "warn", text: `${a.name}: calibration due in ${daysBetween(today, a.calibrationDueOn)} days.` });
    if (a.consumable && a.quantity !== undefined && a.reorderAt !== undefined && a.quantity <= a.reorderAt) out.push({ assetId: a.id, kind: "reorder", tone: "warn", text: `${a.name}: ${a.quantity} left, reorder point is ${a.reorderAt}. Order more.` });
  }
  for (const l of d.loans) if (!l.returnedOn && l.dueBackOn < today) { const a = d.assets.find((x) => x.id === l.assetId)!; out.push({ assetId: a.id, kind: "overdue", tone: "bad", text: `${a.name} was due back ${-daysBetween(today, l.dueBackOn)} days ago.` }); }
  return out;
}
export const isOut = (d: Dataset, assetId: string) => d.loans.find((l) => l.assetId === assetId && !l.returnedOn);
/** Why this asset cannot go out for these dates, or null if it can. */
export function clashFor(d: Dataset, a: Asset, from: string, to: string, byEdition?: string): string | null {
  if (["needs_repair", "lost", "retired"].includes(a.condition)) return `${a.name} is marked ${a.condition.replace("_", " ")}.`;
  if (a.consumable) return (a.quantity ?? 0) < 1 ? `${a.name} has none left.` : null;
  for (const l of d.loans) {
    if (l.assetId !== a.id || l.returnedOn || (byEdition && l.editionId === byEdition)) continue;
    // kit that is out and not yet back holds the asset until it is returned
    if (overlaps(l.issuedOn, l.dueBackOn < to ? to : l.dueBackOn, from, to)) {
      const sq = d.squads.find((q) => q.id === l.squadId)?.name, ed = d.editions.find((e) => e.id === l.editionId)?.name;
      return `${a.name} is already booked${sq ? ` for ${sq}` : ""}${ed ? ` (${ed})` : ""} until ${l.dueBackOn}.`;
    }
  }
  return null;
}
export function issueKit(s: State, actor: Person, requestId: string, assetIds: string[], at: string): { issued: number; clashes: string[] } {
  const d = s.data, req = d.kitRequests.find((r) => r.id === requestId)!;
  const ed = d.editions.find((e) => e.id === req.editionId)!;
  const from = at.slice(0, 10) > ed.startsOn ? ed.startsOn : at.slice(0, 10), to = addDays(ed.endsOn, 1);
  const clashes: string[] = [];
  const ok = assetIds.filter((id) => { const a = d.assets.find((x) => x.id === id)!; const c = clashFor(d, a, from, to, ed.id); if (c) clashes.push(c); return !c; });
  if (clashes.length) return { issued: 0, clashes };
  const sqId = d.squads.find((q) => d.targets.some((t) => t.squadId === q.id && t.editionId === ed.id))?.id;
  for (const id of ok) { const a = d.assets.find((x) => x.id === id)!; if (a.consumable) a.quantity = (a.quantity ?? 1) - 1; d.loans.push({ id: `ln${++s.seq}`, assetId: id, editionId: ed.id, squadId: sqId, quantity: 1, issuedOn: from, dueBackOn: to }); }
  req.status = "fulfilled";
  pushActivity(s, at, actor, "Issued kit", ed.name, ok.map((id) => d.assets.find((x) => x.id === id)!.name).join(", "));
  return { issued: ok.length, clashes };
}
export function returnLoan(s: State, actor: Person, loanId: string, condition: Asset["condition"], note: string, at: string) {
  const d = s.data, l = d.loans.find((x) => x.id === loanId)!, a = d.assets.find((x) => x.id === l.assetId)!;
  l.returnedOn = at.slice(0, 10); l.returnCondition = condition; if (note) l.notes = note;
  if (condition !== "good" && condition !== "new") a.condition = condition; 
  pushActivity(s, at, actor, "Returned kit", a.name, `Condition: ${condition.replace("_", " ")}${note ? `. ${note}` : ""}`);
}
export function declineKit(s: State, actor: Person, requestId: string, at: string) {
  const r = s.data.kitRequests.find((x) => x.id === requestId)!; r.status = "declined";
  pushActivity(s, at, actor, "Declined a kit request", s.data.editions.find((e) => e.id === r.editionId)?.name ?? "", r.text);
}

// ---------------------------------------------------------------- budget
export const CATEGORY_LABEL: Record<BudgetLine["category"], string> = { entry_fee: "Entry fees", transport: "Transport", kit: "Kit and equipment", cover: "Staff cover", accommodation: "Accommodation", other: "Other" };
export interface BudgetRow { category: BudgetLine["category"]; allocation: number; spent: number; committed: number; waiting: number; remaining: number }
export function budgetSummary(d: Dataset, seasonId: string): { rows: BudgetRow[]; total: BudgetRow } {
  const se = d.seasons.find((x) => x.id === seasonId)!;
  const rows = (Object.keys(CATEGORY_LABEL) as BudgetLine["category"][]).map((category) => {
    const ls = d.budget.filter((b) => b.seasonId === seasonId && b.category === category);
    const spent = ls.filter((b) => b.status === "approved" && b.actual !== undefined).reduce((n, b) => n + (b.actual ?? 0), 0);
    const committed = ls.filter((b) => b.status === "approved" && b.actual === undefined).reduce((n, b) => n + b.planned, 0);
    const waiting = ls.filter((b) => b.status === "proposed").reduce((n, b) => n + b.planned, 0);
    const allocation = se.allocations?.[category] ?? 0;
    return { category, allocation, spent, committed, waiting, remaining: allocation - spent - committed };
  });
  const sum = (k: keyof BudgetRow) => rows.reduce((n, r) => n + (r[k] as number), 0);
  return { rows, total: { category: "other", allocation: se.budget, spent: sum("spent"), committed: sum("committed"), waiting: sum("waiting"), remaining: se.budget - sum("spent") - sum("committed") } };
}
export function proposeLine(s: State, actor: Person, o: { category: BudgetLine["category"]; description: string; planned: number; editionId?: string }, at: string): BudgetLine {
  const d = s.data;
  const line: BudgetLine = { id: `b${++s.seq}`, seasonId: d.seasons[d.seasons.length - 1].id, category: o.category, description: o.description, planned: o.planned, editionId: o.editionId || undefined, status: "proposed", proposedBy: actor.id };
  d.budget.push(line);
  pushActivity(s, at, actor, "Added a budget line", o.description, `AED ${o.planned} (${CATEGORY_LABEL[o.category]}). Waiting for the school leader.`);
  return line;
}
export function decideLine(s: State, actor: Person, id: string, approve: boolean, note: string, at: string): string | null {
  const l = s.data.budget.find((b) => b.id === id)!;
  if (!approve && !note.trim()) return "Say why the line is rejected, so the programme admin can act on it.";
  l.status = approve ? "approved" : "rejected"; l.decidedBy = actor.id; l.decidedOn = at.slice(0, 10); l.note = note.trim() || undefined;
  pushActivity(s, at, actor, approve ? "Approved budget line" : "Rejected budget line", l.description, note.trim() || undefined);
  return null;
}

// ---------------------------------------------------------------- settings and roles
export interface SettingDef { key: keyof Settings; label: string; what: string; unit: string; min: number; max: number; step: number; scale?: number; floorNote?: string }
export const SETTING_DEFS: SettingDef[] = [
  { key: "readinessThreshold", label: "Ready threshold", unit: "%", min: 50, max: 100, step: 5, scale: 100, what: "A student counts as ready for an event at this readiness score or above. Changing it changes who is shown as ready everywhere." },
  { key: "plateauDays", label: "Stalled-progress window", unit: "days", min: 14, max: 120, step: 1, what: "If a student's skill levels have not moved for this many days while they kept attending, they appear in Students to check on." },
  { key: "attendanceConcern", label: "Attendance concern", unit: "%", min: 30, max: 95, step: 5, scale: 100, what: "A student who attended less than this share of recent sessions is raised as an attendance concern." },
  { key: "minBasePercent", label: "Smallest group for a percentage", unit: "students", min: MIN_BASE_FOR_PERCENT, max: 100, step: 1, what: `A percentage is only shown when it is based on at least this many students. It cannot go below ${MIN_BASE_FOR_PERCENT}.`, floorNote: `Lowest allowed: ${MIN_BASE_FOR_PERCENT}` },
  { key: "minCell", label: "Smallest count shown", unit: "students", min: MIN_BASE_FOR_CELL, max: 20, step: 1, what: `A count below this is hidden, and so is a count whose remainder is below it, so a hidden figure cannot be worked out from the others. It cannot go below ${MIN_BASE_FOR_CELL}.`, floorNote: `Lowest allowed: ${MIN_BASE_FOR_CELL}` },
  { key: "weeklyCap", label: "Messages per family per week", unit: "messages", min: 1, max: 7, step: 1, what: "No family receives more than this many non-emergency messages in a week. Emergency messages ignore it." },
  { key: "studentPortalMinYear", label: "Student portal opens from", unit: "year", min: 6, max: 13, step: 1, what: "Students below this year group cannot sign in. Their parents still can. The school currently opens it from Year 9." },
];
export const settingValue = (st: Settings, def: SettingDef) => Math.round((st[def.key] as number) * (def.scale ?? 1));
export function changeSetting(s: State, actor: Person, key: string, raw: string, at: string): { ok: boolean; error?: string } {
  const st = s.data.settings;
  if (key === "quietStart" || key === "quietEnd") {
    if (!/^\d{2}:\d{2}$/.test(raw)) return { ok: false, error: "Enter a time such as 20:00." };
    const old = st[key]; st[key] = raw; pushActivity(s, at, actor, "Changed a setting", key === "quietStart" ? "Quiet hours start" : "Quiet hours end", `${old} to ${raw}`); return { ok: true };
  }
  const def = SETTING_DEFS.find((x) => x.key === key);
  if (!def) return { ok: false, error: "That setting does not exist." };
  const n = Number(raw);
  if (!Number.isFinite(n)) return { ok: false, error: "Enter a number." };
  if (n < def.min) return { ok: false, error: def.floorNote ? `${def.label} cannot go below ${def.min}. ${def.floorNote.replace("Lowest allowed", "The floor is")}, so small groups stay hidden.` : `${def.label} cannot be less than ${def.min}.` };
  if (n > def.max) return { ok: false, error: `${def.label} cannot be more than ${def.max}.` };
  const old = settingValue(st, def);
  (st as unknown as Record<string, number>)[key] = n / (def.scale ?? 1);
  pushActivity(s, at, actor, "Changed a setting", def.label, `${old} ${def.unit} to ${n} ${def.unit}`);
  return { ok: true };
}
export function changeRole(s: State, actor: Person, personId: string, role: Role, at: string): string | null {
  if (actor.role !== "leader") return "Only the school leader can change roles.";
  if (personId === actor.id) return "You cannot change your own role.";
  const p = s.data.people.find((x) => x.id === personId)!;
  if (!["teacher", "admin", "leader"].includes(p.role)) return "Only staff roles can be changed here.";
  const old = p.roleLabel; p.role = role; p.roleLabel = { teacher: "Teacher", admin: "Programme admin", leader: "School leader" }[role as "teacher"];
  pushActivity(s, at, actor, "Changed a role", p.name, `${old} to ${p.roleLabel}`);
  return null;
}
export function editContact(s: State, actor: Person, guardianId: string, f: { email: string; phone: string; channel: string; lang: string }, at: string): string | null {
  const g = s.data.guardians.find((x) => x.id === guardianId)!;
  if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return "That email address does not look right.";
  const changes: string[] = [];
  if (g.email !== f.email) changes.push("email"); if (g.phone !== f.phone) changes.push("phone"); if (g.channel !== f.channel) changes.push("channel"); if (g.lang !== f.lang) changes.push("language");
  g.email = f.email; g.phone = f.phone; g.channel = f.channel as Guardian["channel"]; g.lang = f.lang as "en" | "ar";
  pushActivity(s, at, actor, "Changed family contact details", g.name, changes.length ? changes.join(", ") : "No change");
  return null;
}
export type { Loan };
