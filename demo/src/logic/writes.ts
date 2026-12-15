/**
 * Every change the teacher screens make, as plain functions over the state, so rules 3, 5, 11 and 14 can be
 * tested without a browser. Writes that can happen with no signal (a register, a recorded skill) carry an
 * idempotency key: the queue keeps them in order on the device, and syncing the same key twice changes nothing.
 */
import type { ActivityEntry, Award, AttendanceStatus, Competition, Edition, Flag, Level, Person, Requirement, Result, RubricCriterion, State, Write } from "../types";
import { performanceIndex } from "./performance";
import { syncFlags } from "./flags";
import { fullName } from "./summary";

const id = (s: State, p: string) => `${p}${++s.seq}`;
export function pushActivity(s: State, at: string, actor: Pick<Person, "id" | "name">, action: string, subject: string, detail?: string): ActivityEntry {
  const e = { id: id(s, "ac"), at, actorId: actor.id, actorName: actor.name, action, subject, detail };
  s.activity.push(e);
  return e;
}
const personOf = (s: State, pid: string) => s.data.people.find((p) => p.id === pid)!;

// ---------------------------------------------------------------- queue and idempotent apply (rule 14)
export function applyWrite(s: State, w: Write): boolean {
  if (s.ledger.includes(w.key)) return false;
  s.ledger.push(w.key);
  const actor = personOf(s, w.actorId);
  if (w.kind === "attendance") {
    const p = w.payload;
    let sess = s.data.sessions.find((x) => x.squadId === p.squadId && x.date === p.date);
    if (!sess) {
      sess = { id: `ss-${w.key}`, squadId: p.squadId, date: p.date, start: p.start, end: p.end, location: p.location, skillCodes: p.skillCodes, createdBy: w.actorId };
      s.data.sessions.push(sess);
    } else { sess.start = p.start; sess.end = p.end; sess.location = p.location; sess.skillCodes = p.skillCodes; }
    s.data.attendance = s.data.attendance.filter((a) => a.sessionId !== sess!.id);
    for (const r of p.records) s.data.attendance.push({ sessionId: sess.id, studentId: r.studentId, status: r.status });
    const sq = s.data.squads.find((x) => x.id === p.squadId)!;
    pushActivity(s, w.at, actor, "Recorded attendance", `${sq.name}, ${p.date}`, `${p.records.filter((r) => r.status === "present" || r.status === "late").length} of ${p.records.length} there`);
  } else {
    const p = w.payload;
    for (const sid of p.studentIds) s.data.awards.push({ id: `aw-${w.key}-${sid}`, studentId: sid, skillCode: p.skillCode, level: p.level, on: p.on, source: "teacher", status: "verified", proposedBy: w.actorId, verifiedBy: w.actorId, note: p.note });
    const sk = s.data.skills.find((k) => k.code === p.skillCode)!;
    pushActivity(s, w.at, actor, "Recorded a skill", `${sk.name}`, `Level ${p.level} for ${p.studentIds.length} student${p.studentIds.length === 1 ? "" : "s"}`);
  }
  return true;
}
/** With no signal the write waits on the device; otherwise it is applied at once. */
export function submitWrite(s: State, w: Write, offline: boolean): "queued" | "applied" | "duplicate" {
  if (offline) { if (!s.queue.some((q) => q.key === w.key)) s.queue.push(w); return "queued"; }
  return applyWrite(s, w) ? "applied" : "duplicate";
}
export function syncQueue(s: State): { applied: number; skipped: number } {
  let applied = 0, skipped = 0;
  const q = [...s.queue];
  s.queue = [];
  for (const w of q) (applyWrite(s, w) ? applied++ : skipped++);
  return { applied, skipped };
}

// ---------------------------------------------------------------- approvals (rule 11)
export function approveAward(s: State, awardId: string, actor: Person, level?: Level): boolean {
  const a = s.data.awards.find((x) => x.id === awardId);
  if (!a || a.status !== "proposed") return false;
  if (level) a.level = level;
  a.status = "verified"; a.verifiedBy = actor.id;
  return true;
}
export function rejectAward(s: State, awardId: string): boolean {
  const a = s.data.awards.find((x) => x.id === awardId);
  if (!a || a.status !== "proposed") return false;
  a.status = "rejected";
  return true;
}

// ---------------------------------------------------------------- results (rule 5) and rubric suggestions (rule 11)
export interface ResultInput { editionId: string; squadId?: string; entryName: string; studentIds: string[]; placement: number | null; fieldSize: number | null; score?: number; maxScore?: number; rubric: Record<string, number>; awardTitle?: string; feedback?: string }
export function proposeFromRubric(s: State, result: Result, edition: Edition): Award[] {
  const out: Award[] = [];
  for (const c of edition.rubric ?? ([] as RubricCriterion[])) {
    const sc = result.rubric[c.key];
    if (sc === undefined || !Number.isFinite(sc) || c.max <= 0 || sc / c.max < c.threshold) continue;
    for (const sid of result.studentIds) {
      if (s.data.awards.some((a) => a.resultId === result.id && a.studentId === sid && a.criterion === c.key)) continue;
      const a: Award = { id: id(s, "aw"), studentId: sid, skillCode: c.skillCode, level: c.levelIfMet, on: edition.endsOn, source: "rubric", status: "proposed", proposedBy: result.recordedBy, resultId: result.id, criterion: c.key, note: `${c.label}: scored ${sc} of ${c.max} at ${edition.name}` };
      s.data.awards.push(a); out.push(a);
    }
  }
  return out;
}
export function recordResult(s: State, actor: Person, input: ResultInput): { result: Result; proposed: Award[] } {
  const edition = s.data.editions.find((e) => e.id === input.editionId)!;
  const idx = performanceIndex(input.placement, input.fieldSize, s.data.settings.tierWeights[edition.tier]);
  const result: Result = { id: id(s, "rs"), editionId: input.editionId, squadId: input.squadId, entryName: input.entryName, studentIds: input.studentIds, placement: input.placement, fieldSize: input.fieldSize, rubric: input.rubric, awardTitle: input.awardTitle, index: idx.value, flags: idx.flags, recordedBy: actor.id, score: input.score, maxScore: input.maxScore, feedback: input.feedback };
  s.data.results.push(result);
  const proposed = proposeFromRubric(s, result, edition);
  return { result, proposed };
}

// ---------------------------------------------------------------- flags
export function resolveFlag(s: State, flagId: string, actor: Person, note: string, today: string) {
  const f = s.data.flags.find((x) => x.id === flagId);
  if (!f) return;
  f.resolvedOn = today; f.resolvedBy = actor.id; f.note = note;
}
export const checkFlagsAgain = (s: State, today: string): Flag[] => syncFlags(s.data, today, () => id(s, "fl"));

// ---------------------------------------------------------------- competitions
export function suggestCompetition(s: State, actor: Person, c: Pick<Competition, "name" | "organiser" | "discipline" | "tier" | "format" | "note">): Competition {
  const comp: Competition = { id: id(s, "c-n"), name: c.name, nameAr: "", organiser: c.organiser, discipline: c.discipline, tier: c.tier, format: c.format, typicalField: 0, status: actor.role === "teacher" ? "proposed" : "active", proposedBy: actor.id, note: c.note };
  s.data.competitions.push(comp);
  return comp;
}
export function setRequirement(s: State, competitionId: string, editionId: string | null, skillCode: string, level: Level, weight: number, core: boolean) {
  const ex = s.data.requirements.find((r) => r.competitionId === competitionId && r.editionId === editionId && r.skillCode === skillCode);
  if (ex) { ex.level = level; ex.weight = weight; ex.core = core; ex.removed = false; }
  else s.data.requirements.push({ id: id(s, "rq"), competitionId, editionId, skillCode, level, weight, core, removed: false } as Requirement);
}
/** On the competition the row is deleted; on an edition an inherited row is marked removed for that event only. */
export function removeRequirement(s: State, competitionId: string, editionId: string | null, skillCode: string) {
  if (editionId === null) { s.data.requirements = s.data.requirements.filter((r) => !(r.competitionId === competitionId && r.editionId === null && r.skillCode === skillCode)); return; }
  const own = s.data.requirements.find((r) => r.competitionId === competitionId && r.editionId === editionId && r.skillCode === skillCode);
  const inherited = s.data.requirements.find((r) => r.competitionId === competitionId && r.editionId === null && r.skillCode === skillCode);
  if (own && !inherited) { s.data.requirements = s.data.requirements.filter((r) => r !== own); return; }
  if (own) { own.removed = true; return; }
  if (inherited) s.data.requirements.push({ ...inherited, id: id(s, "rq"), editionId, removed: true });
}
export const subjectOf = (s: State, studentId: string) => fullName(s.data.students.find((x) => x.id === studentId)!);
export type { AttendanceStatus, Level };

// ---------------------------------------------------------------- parent messages: drafts and personal handoffs (rule 8, drafting side)
import { renderTemplate } from "./render";
import type { Message } from "../types";
export const NEGATIVE_TYPES = new Set(["attendance_concern", "non_selection", "behaviour_note"]);
export interface MessageKind { id: string; type: string; label: string; help: string; needsEdition?: boolean }
/** What the teacher picks. "Event reminder" and "Kit list" both use the logistics template. */
export const MESSAGE_TYPES: MessageKind[] = [
  { id: "logistics", type: "logistics", label: "Event reminder", help: "Times, places and what to bring for an event.", needsEdition: true },
  { id: "kit_list", type: "logistics", label: "Kit list", help: "What to bring to an event. Uses the event arrangements wording.", needsEdition: true },
  { id: "result_notification", type: "result_notification", label: "Results", help: "Share how a team did at a competition.", needsEdition: true },
  { id: "consent_request", type: "consent_request", label: "Consent request", help: "Ask families for consent, for example to travel.", needsEdition: true },
  { id: "progress_report", type: "progress_report", label: "Progress note", help: "The half-term update. Only notes a teacher has approved are included." },
  { id: "selection_notice", type: "selection_notice", label: "Selection notice", help: "Tell families their child has been picked for a team." },
  { id: "celebration", type: "celebration", label: "Celebration", help: "Celebrate an achievement." },
  { id: "attendance_concern", type: "attendance_concern", label: "Attendance concern", help: "A concern about attendance. Prepared here, sent personally." },
  { id: "non_selection", type: "non_selection", label: "Non-selection", help: "A child was not picked. Prepared here, sent personally." },
];
export interface MessageInput { type: string; squadIds: string[]; studentIds: string[]; editionId?: string; variables: Record<string, string>; title?: string; audience?: string }
const TPL_KEY: Record<string, string> = { logistics: "event_logistics", emergency: "emergency_notice" };
const TONE = /\b(concern(ed|s)?|missed|behind|not ready|worried|worrying|poor(ly)?|failing|failed|disappoint\w*|falling|struggl\w*|unacceptable|warning)\b/i;
/** A message about one child that reads as bad news is not sent by the platform (rule 9). */
export const hasNegativeTone = (text: string) => TONE.test(text);

export function renderFor(s: State, m: Pick<Message, "type" | "editionId" | "variables" | "squadIds">, studentIds: string[], guardianId: string, forceLang?: "en" | "ar") {
  const d = s.data;
  const key = TPL_KEY[m.type] ?? m.type;
  const t = d.templates.filter((x) => x.key === key && x.status === "approved").sort((a, b) => b.version - a.version)[0];
  const g = d.guardians.find((x) => x.id === guardianId)!;
  const lang = forceLang ?? g.lang;
  const studs = studentIds.map((i) => d.students.find((x) => x.id === i)!).filter((x) => x.guardianIds.includes(guardianId));
  const ed = d.editions.find((e) => e.id === m.editionId);
  const sq = d.squads.find((x) => x.id === m.squadIds[0]);
  const notes = d.notes.filter((n) => n.status === "approved" && studs.some((x) => x.id === n.studentId));
  const summary = notes.length ? notes.map((n) => (lang === "ar" ? n.textAr : n.textEn)).join("\n\n") : lang === "ar" ? "لا توجد ملاحظات معتمدة بعد." : "No approved notes yet.";
  const vars = { guardian_name: g.name, child_name: studs[0]?.given ?? "", child_names: studs.map((x) => x.given).join(lang === "ar" ? " و" : " and "), school_name: lang === "ar" ? d.school.nameAr : d.school.name, portal_link: "https://falconheights.example/family", squad_name: sq?.name ?? "", edition_name: ed?.name ?? "", event_date: ed ? ed.startsOn : "", venue: ed?.venue ?? "", progress_summary: summary, ...m.variables };
  const extra = m.variables.note_extra ? `\n\n${m.variables.note_extra}` : "";
  return { lang, subject: renderTemplate(lang === "ar" ? t.subjectAr : t.subjectEn, vars), body: renderTemplate(lang === "ar" ? t.bodyAr : t.bodyEn, vars) + extra, guardian: g };
}
export function audience(s: State, studentIds: string[]): { guardianId: string; studentIds: string[] }[] {
  const by = new Map<string, string[]>();
  for (const sid of studentIds) for (const gid of s.data.students.find((x) => x.id === sid)!.guardianIds) by.set(gid, [...(by.get(gid) ?? []), sid]);
  return [...by.entries()].map(([guardianId, ids]) => ({ guardianId, studentIds: ids }));
}
export interface AudienceSpec { kind: "squad" | "year" | "event" | "family"; squadIds: string[]; year?: number; editionId?: string; studentId?: string }
/** Who a message is for: a squad, a year group, an event's squads, or a single family (via one child). */
export function resolveAudience(s: State, a: AudienceSpec, allowed?: Set<string>): { studentIds: string[]; label: string } {
  const d = s.data;
  let ids: string[] = [], label = "";
  const cur = d.seasons[d.seasons.length - 1].id;
  if (a.kind === "squad") { ids = d.memberships.filter((m) => a.squadIds.includes(m.squadId) && m.status === "active").map((m) => m.studentId); label = a.squadIds.map((i) => d.squads.find((q) => q.id === i)?.name).join(", "); }
  else if (a.kind === "year") { ids = d.students.filter((x) => x.status === "active" && x.year === a.year && d.memberships.some((m) => m.studentId === x.id && m.status === "active" && d.squads.find((q) => q.id === m.squadId)?.seasonId === cur)).map((x) => x.id); label = `Year ${a.year} students in the programme`; }
  else if (a.kind === "event") { const sqs = d.targets.filter((t) => t.editionId === a.editionId).map((t) => t.squadId); ids = d.memberships.filter((m) => sqs.includes(m.squadId) && m.status === "active").map((m) => m.studentId); label = `Squads entered in ${d.editions.find((e) => e.id === a.editionId)?.name ?? "the event"}`; }
  else { const st = d.students.find((x) => x.id === a.studentId); if (st) { ids = [st.id]; label = `The family of ${st.given} ${st.family}`; } }
  ids = [...new Set(ids)].filter((i) => !allowed || allowed.has(i));
  return { studentIds: ids, label };
}
/** Teachers can only draft. Negative types, and bad news about one child, never go out through the platform: they become personal handoffs. */
export function createMessage(s: State, actor: Person, i: MessageInput, at: string): Message {
  const free = Object.values(i.variables).join(" ");
  const toneNegative = i.studentIds.length === 1 && hasNegativeTone(free);
  const negative = NEGATIVE_TYPES.has(i.type) || toneNegative;
  const kind = MESSAGE_TYPES.find((x) => x.type === i.type);
  const label = i.title ?? kind?.label ?? i.type;
  const ed = s.data.editions.find((e) => e.id === i.editionId);
  const sq = s.data.squads.find((x) => x.id === i.squadIds[0]);
  const stu = i.studentIds.length === 1 ? s.data.students.find((x) => x.id === i.studentIds[0]) : undefined;
  const m: Message = { id: id(s, "m"), type: i.type, title: negative && stu ? `${label}: ${stu.given} ${stu.family}${sq ? `, ${sq.name}` : ""}` : `${label}: ${ed?.name ?? sq?.name ?? i.audience ?? ""}`, status: negative ? "manual_handoff" : "draft", createdBy: actor.id, createdOn: at, editionId: i.editionId, squadIds: i.squadIds, studentIds: i.studentIds, variables: i.variables, audience: i.audience, reason: negative ? (toneNegative && !NEGATIVE_TYPES.has(i.type) ? "The wording reads as bad news about one student, so it is prepared for personal sending. The platform never sends this kind of message." : "Prepared here, to be sent personally. The platform never sends this kind of message.") : undefined };
  s.data.messages.push(m);
  if (negative) for (const a of audience(s, i.studentIds).slice(0, 1)) {
    const r = renderFor(s, { ...m, type: NEGATIVE_TYPES.has(i.type) ? i.type : "attendance_concern" }, a.studentIds, a.guardianId);
    s.data.deliveries.push({ id: id(s, "dl"), messageId: m.id, guardianId: a.guardianId, studentIds: a.studentIds, lang: r.lang, planned: r.guardian.channel, attempts: [], status: "pending", subject: r.subject, body: r.body });
  }
  return m;
}
export function previewMessage(s: State, actor: Person, messageId: string, at: string) {
  const m = s.data.messages.find((x) => x.id === messageId);
  if (m) { m.previewedAt = at; pushActivity(s, at, actor, "Previewed a message with the real families", m.title); }
}

// ---------------------------------------------------------------- consent changes made by a parent
export function setMediaConsent(s: State, actor: Person, studentId: string, on: boolean, at: string): void {
  const st = s.data.students.find((x) => x.id === studentId)!;
  if (!on) {
    const cur = s.data.consents.filter((c) => c.studentId === studentId && c.purpose === "media").sort((a, b) => (a.decidedOn < b.decidedOn ? 1 : -1))[0];
    if (cur && !cur.withdrawnOn) cur.withdrawnOn = at;
    pushActivity(s, at, actor, "Withdrew photo and video consent", `${st.given} ${st.family}`, "From now on the child is shown under an alias to leaders and in every generated report and file");
  } else {
    s.data.consents.push({ id: id(s, "cn"), studentId, purpose: "media", decision: "granted", decidedOn: at, method: "parent_portal", version: 1, by: actor.name });
    pushActivity(s, at, actor, "Gave photo and video consent", `${st.given} ${st.family}`, `Form version 1, given by ${actor.name}`);
  }
}
export function decideTravel(s: State, actor: Person, requestId: string, yes: boolean, at: string): void {
  const req = s.data.consentRequests.find((x) => x.id === requestId)!;
  const st = s.data.students.find((x) => x.id === req.studentId)!;
  req.status = yes ? "granted" : "declined";
  s.data.consents.push({ id: id(s, "cn"), studentId: st.id, guardianId: req.guardianId, purpose: "travel", editionId: req.editionId, decision: yes ? "granted" : "declined", decidedOn: at, method: "parent_portal", version: 1, by: actor.name });
  pushActivity(s, at, actor, yes ? "Gave travel consent" : "Declined travel consent", `${st.given} ${st.family}`, s.data.editions.find((e) => e.id === req.editionId)?.name);
}
export function approveTemplate(s: State, actor: Person, templateId: string, at: string): boolean {
  const t = s.data.templates.find((x) => x.id === templateId);
  if (!t || t.status !== "draft") return false;
  for (const o of s.data.templates) if (o.key === t.key && o.status === "approved") o.status = "retired";
  t.status = "approved"; t.approvedBy = actor.id;
  pushActivity(s, at, actor, "Approved a template version", `${t.key.replace(/_/g, " ")}, version ${t.version}`);
  return true;
}
