/**
 * Progress-note sentences. Port of backend/app/services/insights.py. The rules decide what is true; the
 * sentence is rendered only from the computed facts. Every note is a draft until a teacher approves it.
 */
import type { Dataset, ProgressNote, Student } from "../types";
import { AR_MONTHS, halfTerm, monthLong, month } from "./dates";
import { evaluateFlags } from "./flags";
import { LEVEL_NAMES, LEVEL_NAMES_AR, readinessFor } from "./readiness";
import { currentEditions } from "./flags";

type Facts = Record<string, any>;
interface Draft { rule: string; claim: "measured" | "inferred"; facts: Facts }

export function phrase(rule: string, f: Facts): { en: string; ar: string } {
  const name = f.name;
  switch (rule) {
    case "level_progress": {
      let en = `${name} has moved from ${f.fromLevel} to ${f.toLevel} on “${f.skillEn}” across ${f.evidenceCount} piece${f.evidenceCount !== 1 ? "s" : ""} of verified evidence this term.`;
      let ar = `${name}: ارتقاء من مستوى «${f.fromLevelAr}» إلى «${f.toLevelAr}» في «${f.skillAr}»، استنادًا إلى ${f.evidenceCount} من الأدلة المعتمدة هذا الفصل.`;
      if (f.nextSkillEn) {
        en += ` ${name}'s next stretch is “${f.nextSkillEn}”, required for ${f.nextEdition} in ${f.nextMonthEn}.`;
        ar += ` التحدّي التالي لـ${name}: «${f.nextSkillAr}»، وهو مطلوب في ${f.nextEdition} (${f.nextMonthAr}).`;
      }
      return { en, ar };
    }
    case "new_verified_skills":
      return {
        en: `${name} earned ${f.count} new verified skill${f.count !== 1 ? "s" : ""} this half-term, including “${f.exampleEn}”.`,
        ar: `${name}: ${f.count} من المهارات الجديدة المعتمدة في هذا النصف من الفصل، منها «${f.exampleAr}».`,
      };
    case "participation_without_progress":
      return {
        en: `${name} has entered ${f.events} event${f.events !== 1 ? "s" : ""} and attended ${f.sessions} session${f.sessions !== 1 ? "s" : ""} but has earned no new verified skill ${f.sinceEn}. Worth a conversation: participation without progression usually means the challenge level is wrong.`,
        ar: `${name}: مشاركة في ${f.events} من الفعاليات وحضور ${f.sessions} من الجلسات التدريبية، دون أي مهارة جديدة معتمدة ${f.sinceAr}. يستحق الأمر نقاشًا، فالمشاركة دون تقدّم تعني غالبًا أن مستوى التحدّي غير مناسب.`,
      };
    case "under_challenged":
      return { en: `${name} is Advanced on every skill the current programme requires and is being under-challenged.`, ar: `${name}: المستوى المتقدّم في جميع المهارات التي يتطلبها البرنامج الحالي، ما يعني الحاجة إلى تحدٍّ أكبر.` };
    case "attendance_strong":
      return { en: `${name} attended ${f.attended} of ${f.total} training sessions this half-term.`, ar: `${name}: حضور ${f.attended} من أصل ${f.total} جلسة تدريبية في هذا النصف من الفصل.` };
  }
  throw new Error(`unknown rule ${rule}`);
}

export function draftInsights(data: Dataset, student: Student, today: string): Draft[] {
  const ht = halfTerm(today);
  const name = student.given;
  const out: Draft[] = [];
  const skills = new Map(data.skills.map((s) => [s.code, s]));
  const awards = data.awards.filter((a) => a.studentId === student.id && a.status === "verified");
  const before = new Map<string, number>(), after = new Map<string, number>(), inPeriod = new Map<string, typeof awards>();
  for (const a of awards) {
    if (a.on < ht.start) before.set(a.skillCode, Math.max(before.get(a.skillCode) ?? 0, a.level));
    if (a.on <= ht.end) after.set(a.skillCode, Math.max(after.get(a.skillCode) ?? 0, a.level));
    if (a.on >= ht.start && a.on <= ht.end) inPeriod.set(a.skillCode, [...(inPeriod.get(a.skillCode) ?? []), a]);
  }
  const progress = [...inPeriod.keys()].filter((c) => (before.get(c) ?? 0) >= 1 && (after.get(c) ?? 0) > (before.get(c) ?? 0));
  if (progress.length) {
    const best = progress.sort((a, b) => (after.get(b)! - before.get(b)!) - (after.get(a)! - before.get(a)!) || (inPeriod.get(b)!.map((x) => x.on).sort().pop()! < inPeriod.get(a)!.map((x) => x.on).sort().pop()! ? -1 : 1))[0];
    const sk = skills.get(best)!;
    const facts: Facts = { name, skillCode: sk.code, skillEn: sk.parentEn, skillAr: sk.parentAr, fromLevel: LEVEL_NAMES[before.get(best)!], toLevel: LEVEL_NAMES[after.get(best)!], fromLevelAr: LEVEL_NAMES_AR[before.get(best)!], toLevelAr: LEVEL_NAMES_AR[after.get(best)!], evidenceCount: inPeriod.get(best)!.length, awardIds: inPeriod.get(best)!.map((a) => a.id) };
    for (const ed of currentEditions(data, student.id, today).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1))) {
      const res = readinessFor(data, student.id, ed);
      if (res.gaps.length) {
        const g = res.gaps[0].req.skill;
        Object.assign(facts, { nextSkillEn: g.parentEn, nextSkillAr: g.parentAr, nextSkillCode: g.code, nextEdition: ed.name, nextMonthEn: monthLong(ed.startsOn), nextMonthAr: AR_MONTHS[month(ed.startsOn) - 1] });
        break;
      }
    }
    out.push({ rule: "level_progress", claim: "measured", facts });
  }
  const fresh = [...inPeriod.keys()].filter((c) => !(before.get(c) ?? 0));
  if (fresh.length) {
    const ex = skills.get(fresh[0])!;
    out.push({ rule: "new_verified_skills", claim: "measured", facts: { name, count: fresh.length, exampleEn: ex.parentEn, exampleAr: ex.parentAr, skillCodes: fresh.sort() } });
  }
  for (const f of evaluateFlags(data, today, [student])) {
    if (f.kind === "plateau") {
      const last = f.facts.lastVerifiedAwardOn as string | null;
      out.push({ rule: "participation_without_progress", claim: "inferred", facts: { name, events: f.facts.eventsEntered, sessions: f.facts.sessionsAttended, sinceEn: last ? `since ${monthLong(last)}` : "yet", sinceAr: last ? `منذ ${AR_MONTHS[month(last) - 1]}` : "حتى الآن", rule: f.rule } });
    } else if (f.kind === "stretch") out.push({ rule: "under_challenged", claim: "inferred", facts: { name, ...f.facts, rule: f.rule } });
  }
  const sessById = new Map(data.sessions.map((s) => [s.id, s.date]));
  const rows = data.attendance.filter((a) => a.studentId === student.id && (sessById.get(a.sessionId) ?? "") >= ht.start && (sessById.get(a.sessionId) ?? "") <= ht.end);
  const total = rows.filter((r) => r.status !== "excused").length;
  const attended = rows.filter((r) => r.status === "present" || r.status === "late").length;
  if (total >= 4 && attended / total >= 0.9) out.push({ rule: "attendance_strong", claim: "measured", facts: { name, attended, total } });
  return out.map((d) => ({ ...d, facts: { ...d.facts, period: ht.id } }));
}

export function generateNotes(data: Dataset, student: Student, today: string, idGen: () => string): ProgressNote[] {
  return draftInsights(data, student, today).map((d) => {
    const t = phrase(d.rule, d.facts);
    return { id: idGen(), studentId: student.id, period: d.facts.period, rule: d.rule, claim: d.claim, textEn: t.en, textAr: t.ar, status: "draft" as const };
  });
}
