/** Numbers behind each role's home screen. Pure functions over the dataset. */
import type { Dataset, Edition, Person, Squad, Student } from "../types";
import { addDays, daysBetween } from "./dates";
import { scopedStudents, squadMembers, currentSeasonId, mySquads } from "./access";
import { readinessFor } from "./readiness";
import { evaluateFlags } from "./flags";
import * as sup from "./suppression";

export const fullName = (s: Student) => `${s.given} ${s.family}`;
export const studentById = (d: Dataset, id: string) => d.students.find((s) => s.id === id)!;
export const editionById = (d: Dataset, id: string) => d.editions.find((e) => e.id === id)!;
export const competitionOf = (d: Dataset, e: Edition) => d.competitions.find((c) => c.id === e.competitionId)!;
export const squadsOfStudent = (d: Dataset, studentId: string, onlyCurrent = true): Squad[] => {
  const ids = d.memberships.filter((m) => m.studentId === studentId && m.status === "active").map((m) => m.squadId);
  return d.squads.filter((s) => ids.includes(s.id) && (!onlyCurrent || s.seasonId === currentSeasonId(d)));
};

export function nextEditionFor(d: Dataset, squadId: string, today: string): Edition | undefined {
  return d.targets.filter((t) => t.squadId === squadId).map((t) => editionById(d, t.editionId)).filter((e) => e.endsOn >= today).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1))[0];
}
export function nextSession(d: Dataset, squadId: string, today: string) {
  return d.sessions.filter((s) => s.squadId === squadId && s.date >= today).sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1))[0];
}
export const registerTaken = (d: Dataset, sessionId: string) => d.attendance.some((a) => a.sessionId === sessionId);

export function attentionFor(d: Dataset, p: Person, today: string) {
  const scope = new Set(scopedStudents(d, p).map((s) => s.id));
  const squads = mySquads(d, p);
  const proposed = d.awards.filter((a) => a.status === "proposed" && scope.has(a.studentId));
  const flags = d.flags.filter((f) => !f.resolvedOn && scope.has(f.studentId));
  const notes = d.notes.filter((n) => n.status === "draft" && scope.has(n.studentId));
  const registers = d.sessions.filter((s) => s.date === today && squads.some((q) => q.id === s.squadId) && !registerTaken(d, s.id));
  const myDrafts = d.messages.filter((m) => m.status === "draft" && m.createdBy === p.id);
  const handoffs = d.messages.filter((m) => m.status === "manual_handoff" && (p.role !== "teacher" || m.createdBy === p.id));
  const toRelease = d.messages.filter((m) => m.status === "draft");
  const templates = d.templates.filter((t) => t.status === "draft");
  const spend = d.budget.filter((b) => b.status === "proposed");
  const kit = d.kitRequests.filter((k) => k.status === "open");
  const comps = d.competitions.filter((c) => c.status === "proposed");
  return { proposed, flags, notes, registers, myDrafts, handoffs, toRelease, templates, spend, kit, comps };
}

export function participantsOf(d: Dataset, seasonId: string): Set<string> {
  const sq = new Set(d.squads.filter((s) => s.seasonId === seasonId).map((s) => s.id));
  return new Set(d.memberships.filter((m) => sq.has(m.squadId) && m.status === "active").map((m) => m.studentId));
}

/** The six numbers, each with its base and, where small, the reason it is withheld. */
export function leaderNumbers(d: Dataset, today: string) {
  const lim = { minBasePercent: d.settings.minBasePercent, minCell: d.settings.minCell };
  const season = d.seasons[d.seasons.length - 1];
  const prev = d.seasons[d.seasons.length - 2];
  const roll = d.students.filter((s) => s.status === "active");
  const rollIds = new Set(roll.map((s) => s.id));
  const parts = [...participantsOf(d, season.id)].filter((id) => rollIds.has(id));
  const evidenced = new Set(d.awards.filter((a) => a.status === "verified" && rollIds.has(a.studentId)).map((a) => a.skillCode));
  const lines = d.budget.filter((b) => b.seasonId === season.id);
  const actual = lines.filter((b) => b.status === "approved").reduce((a, b) => a + (b.actual ?? 0), 0);
  const upcoming = d.editions.filter((e) => e.startsOn >= today && e.startsOn <= addDays(today, 30)).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  const flags = d.flags.filter((f) => !f.resolvedOn);
  const prevN = participantsOf(d, prev.id).size;
  return {
    season, prev,
    participation: sup.percent(parts.length, roll.length, lim, { label: "Participation against school roll", denominatorLabel: "students on roll" }),
    coverage: sup.percent(evidenced.size, d.skills.length, lim, { label: "Taxonomy skills with verified evidence", denominatorLabel: "skills in the taxonomy", applyBaseRule: false }),
    spend: { ...sup.money(actual, { label: "Actual spend against season budget", denominator: season.budget, denominatorLabel: "season envelope" }), awaiting: lines.filter((b) => b.status === "proposed").length },
    upcoming, 
    flagged: sup.count(flags.length, lim, { label: "Open flags needing attention" }),
    flagKinds: { plateau: flags.filter((f) => f.kind === "plateau").length, stretch: flags.filter((f) => f.kind === "stretch").length, attendance: flags.filter((f) => f.kind === "attendance").length },
    trend: { prev: sup.count(prevN, lim, { label: prev.name }), cur: sup.count(parts.length, lim, { label: season.name }), prevN, curN: parts.length },
  };
}

/** Per-squad figures for the teacher's home: members, next event and how many are ready for it. */
export function squadCard(d: Dataset, sq: Squad, today: string) {
  const members = squadMembers(d, sq.id);
  const ed = nextEditionFor(d, sq.id, today);
  const results = ed ? members.map((m) => readinessFor(d, m.id, ed)) : [];
  const ready = results.filter((r) => r.ready).length;
  return { squad: sq, members, edition: ed, daysTo: ed ? daysBetween(today, ed.startsOn) : null, ready, total: results.length, session: nextSession(d, sq.id, today) };
}

export { evaluateFlags };
