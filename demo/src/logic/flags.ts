/**
 * Stretch, plateau and attendance flags. Port of backend/app/services/flags.py. Each finding keeps the
 * rule that triggered it and the facts behind it, so screens and reports can show why.
 * These are assessments of demonstrated skills and participation, never of personality.
 */
import type { Dataset, Flag, FlagKind, Student } from "../types";
import { addDays, daysBetween, fmtDate, monthLong, year } from "./dates";
import { earnedEvidence, effectiveRequirements } from "./readiness";

export const ATTENDANCE_LOOKBACK = 6;
export interface FlagFinding {
  studentId: string;
  kind: FlagKind;
  rule: string;
  explanation: string;
  facts: Record<string, unknown>;
}

export const FLAG_LABEL: Record<FlagKind, string> = { plateau: "Progress has stalled", stretch: "Ready for more challenge", attendance: "Attendance has dropped" };
export const FLAG_HINT: Record<FlagKind, string> = {
  plateau: "Attending and competing, but no new verified skill for a while. Usually a sign the challenge level is wrong.",
  stretch: "Advanced on everything the current competitions ask for. Consider a higher tier.",
  attendance: "Below the attendance line over the last six sessions. Messages about this are always sent personally.",
};

export function currentEditions(data: Dataset, studentId: string, today: string) {
  const squadIds = data.memberships.filter((m) => m.studentId === studentId && m.status === "active").map((m) => m.squadId);
  const ids = new Set(data.targets.filter((t) => squadIds.includes(t.squadId)).map((t) => t.editionId));
  return data.editions.filter((e) => ids.has(e.id) && e.endsOn >= today);
}

export function evaluateFlags(data: Dataset, today: string, students: Student[] = data.students): FlagFinding[] {
  const out: FlagFinding[] = [];
  const active = students.filter((s) => s.status === "active");
  const st = data.settings;

  // Stretch: Advanced on every required skill for all current competitions
  for (const s of active) {
    const eds = currentEditions(data, s.id, today);
    if (!eds.length) continue;
    const reqs = new Map<string, string>();
    for (const e of eds) for (const r of effectiveRequirements(data, e)) reqs.set(r.skill.code, r.skill.code);
    if (!reqs.size) continue;
    const ev = earnedEvidence(data.awards, s.id);
    if ([...reqs.keys()].every((c) => (ev.get(c)?.level ?? 0) >= 4)) {
      out.push({
        studentId: s.id, kind: "stretch",
        rule: "Advanced (level 4) on every required skill for all current competitions",
        explanation: `${s.given} ${s.family} is Advanced on all ${reqs.size} skills required by ${eds.length} current competition${eds.length !== 1 ? "s" : ""}. Consider a higher-tier competition.`,
        facts: { editions: eds.map((e) => ({ id: e.id, name: e.name })), requiredSkillCodes: [...reqs.keys()].sort() },
      });
    }
  }

  // Plateau: no new verified award in the window despite continued participation
  const windowStart = addDays(today, -st.plateauDays);
  for (const s of active) {
    const mine = data.memberships.filter((m) => m.studentId === s.id && m.status === "active");
    if (!mine.length) continue;
    const joined = mine.map((m) => m.joinedOn).sort()[0];
    if (joined > windowStart || s.enrolledOn > windowStart) continue;
    const sessionIds = new Map(data.sessions.map((x) => [x.id, x.date]));
    const attended = data.attendance.filter((a) => a.studentId === s.id && (a.status === "present" || a.status === "late") && (sessionIds.get(a.sessionId) ?? "") >= windowStart).length;
    const events = new Set(
      data.results.filter((r) => r.studentIds.includes(s.id) && (data.editions.find((e) => e.id === r.editionId)?.startsOn ?? "") >= windowStart).map((r) => r.id),
    ).size;
    if (attended === 0 && events === 0) continue;
    const last = data.awards.filter((a) => a.studentId === s.id && a.status === "verified").map((a) => a.on).sort().pop();
    if (last && last >= windowStart) continue;
    const since = last ? `since ${monthLong(last)} ${year(last)}` : "yet";
    out.push({
      studentId: s.id, kind: "plateau",
      rule: `No new verified skill award in ${st.plateauDays} days of active enrolment despite continued participation`,
      explanation: `${s.given} ${s.family} has attended ${attended} session${attended !== 1 ? "s" : ""} and entered ${events} event${events !== 1 ? "s" : ""} in the last ${st.plateauDays} days but has earned no new verified skill ${since}.`,
      facts: { windowDays: st.plateauDays, sessionsAttended: attended, eventsEntered: events, lastVerifiedAwardOn: last ?? null },
    });
  }

  // Attendance concern (staff only; messages about it are always personal)
  const dateOf = new Map(data.sessions.map((x) => [x.id, x.date]));
  for (const s of active) {
    const rows = data.attendance.filter((a) => a.studentId === s.id).map((a) => ({ d: dateOf.get(a.sessionId) ?? "", st: a.status })).sort((a, b) => (a.d < b.d ? 1 : -1)).slice(0, ATTENDANCE_LOOKBACK);
    if (rows.length < ATTENDANCE_LOOKBACK) continue;
    const counted = rows.filter((r) => r.st !== "excused");
    if (!counted.length) continue;
    const rate = counted.filter((r) => r.st === "present" || r.st === "late").length / counted.length;
    if (rate < st.attendanceConcern) {
      out.push({
        studentId: s.id, kind: "attendance",
        rule: `Attendance below ${Math.round(st.attendanceConcern * 100)}% across the last ${ATTENDANCE_LOOKBACK} recorded sessions (excused absences excluded)`,
        explanation: `${s.given} ${s.family} attended ${Math.floor(rate * 100)}% of the last ${counted.length} unexcused sessions.`,
        facts: { ratePercent: Math.floor(rate * 100), sessionsCounted: counted.length },
      });
    }
  }
  return out;
}

export const factsLine = (f: FlagFinding): string => {
  const x = f.facts as Record<string, any>;
  if (f.kind === "plateau") return `${x.sessionsAttended} sessions and ${x.eventsEntered} events in ${x.windowDays} days; last verified skill ${x.lastVerifiedAwardOn ? fmtDate(x.lastVerifiedAwardOn) : "none yet"}.`;
  if (f.kind === "stretch") return `${(x.requiredSkillCodes as string[]).length} required skills, all at level 4, for ${(x.editions as { name: string }[]).map((e) => e.name).join(" and ")}.`;
  return `${x.ratePercent}% of the last ${x.sessionsCounted} counted sessions.`;
};

/** Persist findings: raise new flags, refresh open ones, resolve open ones that are no longer true. */
export function syncFlags(data: Dataset, today: string, idGen: () => string): Flag[] {
  const findings = evaluateFlags(data, today);
  const raised: Flag[] = [];
  const seen = new Set<string>();
  for (const f of findings) {
    const key = `${f.studentId}|${f.kind}`;
    seen.add(key);
    const open = data.flags.find((x) => x.studentId === f.studentId && x.kind === f.kind && !x.resolvedOn);
    if (open) {
      open.rule = f.rule; open.explanation = f.explanation; open.facts = f.facts;
    } else {
      // a flag a member of staff marked as dealt with stays quiet for 30 days
      if (data.flags.some((x) => x.studentId === f.studentId && x.kind === f.kind && x.resolvedBy && x.resolvedBy !== "system" && x.resolvedOn && daysBetween(x.resolvedOn, today) <= 30)) continue;
      const flag: Flag = { id: idGen(), studentId: f.studentId, kind: f.kind, rule: f.rule, explanation: f.explanation, facts: f.facts, raisedOn: today };
      data.flags.push(flag);
      raised.push(flag);
    }
  }
  for (const fl of data.flags) if (!fl.resolvedOn && !seen.has(`${fl.studentId}|${fl.kind}`)) { fl.resolvedOn = today; fl.resolvedBy = "system"; }
  return raised;
}
