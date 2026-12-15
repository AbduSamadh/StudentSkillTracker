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
export const MESSAGE_TYPES: { type: string; label: string; help: string }[] = [
  { type: "selection_notice", label: "Selection notice", help: "Tell families their child has been picked for a team." },
  { type: "logistics", label: "Logistics", help: "Times, places and what to bring for an event." },
  { type: "consent_request", label: "Consent request", help: "Ask families for consent, for example to travel." },
  { type: "result_notification", label: "Result notification", help: "Share how a team did at a competition." },
  { type: "celebration", label: "Celebration", help: "Celebrate an achievement." },
  { type: "attendance_concern", label: "Attendance concern", help: "A concern about attendance. Prepared here, sent personally." },
  { type: "non_selection", label: "Non-selection", help: "A child was not picked. Prepared here, sent personally." },
];
export interface MessageInput { type: string; squadIds: string[]; studentIds: string[]; editionId?: string; variables: Record<string, string> }
const TPL_KEY: Record<string, string> = { logistics: "event_logistics" };
export function renderFor(s: State, m: Pick<Message, "type" | "editionId" | "variables" | "squadIds">, studentIds: string[], guardianId: string) {
  const d = s.data;
  const t = d.templates.find((x) => x.key === (TPL_KEY[m.type] ?? m.type) && x.status === "approved")!;
  const g = d.guardians.find((x) => x.id === guardianId)!;
  const studs = studentIds.map((i) => d.students.find((x) => x.id === i)!).filter((x) => x.guardianIds.includes(guardianId));
  const ed = d.editions.find((e) => e.id === m.editionId);
  const sq = d.squads.find((x) => x.id === m.squadIds[0]);
  const vars = { guardian_name: g.name, child_name: studs[0]?.given ?? "", child_names: studs.map((x) => x.given).join(" and "), school_name: d.school.name, portal_link: "https://falconheights.example/family", squad_name: sq?.name ?? "", edition_name: ed?.name ?? "", event_date: ed ? ed.startsOn : "", venue: ed?.venue ?? "", ...m.variables };
  return { lang: g.lang, subject: renderTemplate(g.lang === "ar" ? t.subjectAr : t.subjectEn, vars), body: renderTemplate(g.lang === "ar" ? t.bodyAr : t.bodyEn, vars), guardian: g };
}
export function audience(s: State, studentIds: string[]): { guardianId: string; studentIds: string[] }[] {
  const by = new Map<string, string[]>();
  for (const sid of studentIds) for (const gid of s.data.students.find((x) => x.id === sid)!.guardianIds) by.set(gid, [...(by.get(gid) ?? []), sid]);
  return [...by.entries()].map(([guardianId, ids]) => ({ guardianId, studentIds: ids }));
}
/** Teachers can only draft. Negative types never go out through the platform: they become personal handoffs. */
export function createMessage(s: State, actor: Person, i: MessageInput, at: string): Message {
  const negative = NEGATIVE_TYPES.has(i.type);
  const label = MESSAGE_TYPES.find((x) => x.type === i.type)?.label ?? i.type;
  const ed = s.data.editions.find((e) => e.id === i.editionId);
  const sq = s.data.squads.find((x) => x.id === i.squadIds[0]);
  const stu = i.studentIds.length === 1 ? s.data.students.find((x) => x.id === i.studentIds[0]) : undefined;
  const m: Message = { id: id(s, "m"), type: i.type, title: negative && stu ? `${label}: ${stu.given} ${stu.family}${sq ? `, ${sq.name}` : ""}` : `${label}: ${ed?.name ?? sq?.name ?? ""}`, status: negative ? "manual_handoff" : "draft", createdBy: actor.id, createdOn: at, editionId: i.editionId, squadIds: i.squadIds, studentIds: i.studentIds, variables: i.variables, reason: negative ? "Prepared here, to be sent personally. The platform never sends this kind of message." : undefined };
  s.data.messages.push(m);
  if (negative) for (const a of audience(s, i.studentIds).slice(0, 1)) {
    const r = renderFor(s, m, a.studentIds, a.guardianId);
    s.data.deliveries.push({ id: id(s, "dl"), messageId: m.id, guardianId: a.guardianId, studentIds: a.studentIds, lang: r.lang, planned: r.guardian.channel, attempts: [], status: "pending", subject: r.subject, body: r.body });
  }
  return m;
}
