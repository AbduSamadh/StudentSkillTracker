/**
 * Rule-based, explainable recommendations. Port of backend/app/services/recommendations.py.
 * No machine learning. Every recommendation carries a sentence a teacher can repeat to a parent and
 * the checks that produced it. It is a worked-out claim, labelled as such wherever it is shown.
 */
import type { Dataset, Edition, Student } from "../types";
import { fmtDate, fmtDateAr } from "./dates";
import { examClashForYear } from "./clashes";
import { readinessFor, sharedGaps, readinessClusters, type ReadinessResult } from "./readiness";

export const ALMOST_READY_MARGIN = 0.15;

export interface Check {
  key: "eligible" | "readiness" | "registration_open" | "budget" | "no_exam_clash";
  passed: boolean;
  en: string;
  ar: string;
}
export interface Recommendation {
  edition: Edition;
  competitionName: string;
  readiness: ReadinessResult;
  checks: Check[];
  reasonEn: string;
  reasonAr: string;
}
export interface Recommendations {
  thresholdPercent: number;
  recommended: Recommendation[];
  almost: Recommendation[];
  notRecommended: Recommendation[];
}

export function seasonBudgetRemaining(data: Dataset, seasonId: string): number | null {
  const s = data.seasons.find((x) => x.id === seasonId);
  if (!s) return null;
  const committed = data.budget.filter((b) => b.seasonId === seasonId && b.status === "approved").reduce((a, b) => a + b.planned, 0);
  return s.budget - committed;
}

const yearRange = (e: Edition) => (e.yearMin && e.yearMax ? `${e.yearMin}–${e.yearMax}` : e.yearMin ? `${e.yearMin}+` : e.yearMax ? `up to ${e.yearMax}` : "all");
const lcFirst = (t: string) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const joinEn = (p: string[]) => (p.length <= 1 ? p.join("") : `${p.slice(0, -1).join(", ")}, and ${p[p.length - 1]}`);

export function competitionRecommendations(data: Dataset, student: Student, today: string): Recommendations {
  const threshold = data.settings.readinessThreshold;
  const pct = Math.round(threshold * 100);
  const rec: Recommendation[] = [], almost: Recommendation[] = [], other: Recommendation[] = [];
  const eds = data.editions
    .filter((e) => e.startsOn >= today && data.competitions.find((c) => c.id === e.competitionId)?.status === "active")
    .sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  for (const ed of eds) {
    const checks: Check[] = [];
    const eligible = (ed.yearMin == null || student.year >= ed.yearMin) && (ed.yearMax == null || student.year <= ed.yearMax);
    checks.push({ key: "eligible", passed: eligible, en: `Year ${student.year} ${eligible ? "is" : "is not"} eligible (Years ${yearRange(ed)})`, ar: `الصف ${student.year} ${eligible ? "مؤهل" : "غير مؤهل"} (الصفوف ${yearRange(ed)})` });
    if (!eligible) continue;
    const res = readinessFor(data, student.id, ed, threshold);
    if (res.score === null) checks.push({ key: "readiness", passed: false, en: "skill requirements are not catalogued yet", ar: "متطلبات المهارات لم تُحدَّد بعد" });
    else {
      const why = res.coreGaps.length ? `, and an essential skill is still missing (${lcFirst(res.coreGaps[0].req.skill.parentEn)})` : "";
      checks.push({ key: "readiness", passed: res.ready, en: `readiness is ${res.percent}% against the ${pct}% threshold${why}`, ar: `نسبة الجاهزية ${res.percent}% مقابل الحد المطلوب ${pct}%${res.coreGaps.length ? "، وتنقص مهارة أساسية" : ""}` });
    }
    const reg = (!ed.regOpens || ed.regOpens <= today) && (!ed.regCloses || today <= ed.regCloses);
    let en: string, ar: string;
    if (reg) { en = ed.regCloses ? `registration is open until ${fmtDate(ed.regCloses)}` : "registration is open"; ar = ed.regCloses ? `التسجيل مفتوح حتى ${fmtDateAr(ed.regCloses)}` : "التسجيل مفتوح"; }
    else if (ed.regOpens && ed.regOpens > today) { en = `registration opens ${fmtDate(ed.regOpens)}`; ar = `يفتح التسجيل في ${fmtDateAr(ed.regOpens)}`; }
    else { en = "registration has closed"; ar = "أُغلق التسجيل"; }
    checks.push({ key: "registration_open", passed: reg, en, ar });

    const remaining = seasonBudgetRemaining(data, ed.seasonId);
    if (!ed.fee) checks.push({ key: "budget", passed: true, en: "there is no entry fee", ar: "لا توجد رسوم مشاركة" });
    else if (remaining === null) checks.push({ key: "budget", passed: true, en: `the AED ${ed.fee} entry fee has no season envelope to check against`, ar: `رسوم المشاركة ${ed.fee} درهم دون ميزانية موسمية للمقارنة` });
    else {
      const within = ed.fee <= remaining;
      checks.push({ key: "budget", passed: within, en: `the AED ${ed.fee} entry fee ${within ? "fits" : "exceeds"} the remaining season budget`, ar: `رسوم المشاركة ${ed.fee} درهم ${within ? "ضمن" : "تتجاوز"} الميزانية المتبقية للموسم` });
    }
    const clash = examClashForYear(ed, student.year, data.examWindows);
    checks.push({ key: "no_exam_clash", passed: !clash, en: clash ? `it clashes with ${clash.name}` : "no exam window clashes", ar: clash ? `يتعارض مع ${clash.name}` : "لا يوجد تعارض مع فترة الامتحانات" });

    const failed = checks.filter((c) => !c.passed);
    const base = { edition: ed, competitionName: data.competitions.find((c) => c.id === ed.competitionId)?.name ?? "", readiness: res, checks };
    if (!failed.length) rec.push({ ...base, reasonEn: `Recommended: ${joinEn(checks.map((c) => c.en))}.`, reasonAr: `مُوصى به: ${checks.map((c) => c.ar).join("، و")}.` });
    else if (failed.length === 1 && failed[0].key === "readiness" && res.score !== null && res.score >= threshold - ALMOST_READY_MARGIN) {
      const n = res.gaps.length;
      almost.push({ ...base, reasonEn: `Not yet: readiness is ${res.percent}%, ${n} skill${n !== 1 ? "s" : ""} away from being ready.`, reasonAr: `ليس بعد: نسبة الجاهزية ${res.percent}%، وتفصله ${n} مهارة عن الجاهزية.` });
    } else other.push({ ...base, reasonEn: `Not recommended: ${joinEn(failed.map((c) => c.en))}.`, reasonAr: `غير مُوصى به: ${failed.map((c) => c.ar).join("، و")}.` });
  }
  return { thresholdPercent: pct, recommended: rec, almost, notRecommended: other };
}

export interface SquadEditionReadiness {
  edition: Edition;
  results: ReadinessResult[];
  readyCount: number;
  memberCount: number;
  gaps: ReturnType<typeof sharedGaps>;
  clusters: ReturnType<typeof readinessClusters>;
}
export interface FocusSuggestion { code: string; name: string; studentCount: number; unblocks: number; text: string }

/** Readiness per member for each upcoming target edition, the shared gap list and a suggested focus. */
export function squadReadiness(data: Dataset, squadId: string, today: string, editionId?: string) {
  const threshold = data.settings.readinessThreshold;
  const memberIds = data.memberships.filter((m) => m.squadId === squadId && m.status === "active").map((m) => m.studentId);
  let eds = data.targets.filter((t) => t.squadId === squadId).map((t) => data.editions.find((e) => e.id === t.editionId)!).filter(Boolean);
  eds = editionId ? eds.filter((e) => e.id === editionId) : eds.filter((e) => e.endsOn >= today);
  eds.sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  const per: SquadEditionReadiness[] = [];
  const pool = new Map<string, { code: string; name: string; students: Set<string>; unblocked: Set<string>; editions: string[] }>();
  for (const ed of eds) {
    const results = memberIds.map((id) => readinessFor(data, id, ed, threshold));
    const gaps = sharedGaps(results, threshold);
    for (const g of gaps) {
      let p = pool.get(g.skill.code);
      if (!p) pool.set(g.skill.code, (p = { code: g.skill.code, name: g.skill.name, students: new Set(), unblocked: new Set(), editions: [] }));
      g.students.forEach((s) => { p!.students.add(s.studentId); if (s.wouldUnblock) p!.unblocked.add(s.studentId); });
      p.editions.push(ed.name);
    }
    per.push({ edition: ed, results, readyCount: results.filter((r) => r.ready).length, memberCount: results.length, gaps, clusters: readinessClusters(results) });
  }
  const focus: FocusSuggestion[] = [...pool.values()]
    .sort((a, b) => b.unblocked.size - a.unblocked.size || b.students.size - a.students.size || (a.code < b.code ? -1 : 1))
    .slice(0, 3)
    .map((f) => ({
      code: f.code, name: f.name, studentCount: f.students.size, unblocks: f.unblocked.size,
      text: `Cover ${f.name}: ${f.students.size} of ${memberIds.length} students have it as a gap${f.unblocked.size ? `, and closing it would make ${f.unblocked.size} ready` : ""} for ${[...new Set(f.editions)].join(", ")}.`,
    }));
  return { thresholdPercent: Math.round(threshold * 100), editions: per, focus, memberCount: memberIds.length };
}
