/**
 * Readiness and gap analysis. Port of backend/app/services/readiness.py.
 *
 *   Readiness = Σ w · min(L_earned / L_required, 1) / Σ w
 *
 * Only verified, non-revoked awards count. The highest level wins; on a tie the latest award.
 * An essential (core) requirement below its level means "not ready" whatever the score.
 */
import type { Award, Dataset, Edition, ISODate, Requirement, Skill } from "../types";

export const LEVEL_NAMES: Record<number, string> = { 0: "Not yet evidenced", 1: "Emerging", 2: "Developing", 3: "Secure", 4: "Advanced" };
export const LEVEL_NAMES_AR: Record<number, string> = { 0: "لم يُثبَت بعد", 1: "ناشئ", 2: "متطور", 3: "متمكّن", 4: "متقدّم" };
export const FORMULA = "Σ w·min(earned/required, 1) / Σ w";
export const SOURCE_CONFIDENCE: Record<string, "high" | "medium" | "low"> = { rubric: "high", teacher: "high", artefact: "medium", self: "low" };

export interface Evidence {
  level: number;
  awardId: string;
  source: Award["source"];
  confidence: "high" | "medium" | "low";
  on: ISODate;
  verifiedBy?: string;
  note?: string;
}
export interface EffectiveRequirement {
  skill: Skill;
  level: number;
  weight: number;
  core: boolean;
  inherited: boolean;
  requirementId: string;
}
export interface ReadinessLine {
  req: EffectiveRequirement;
  earned: number;
  evidence: Evidence | null;
  ratio: number;
  contribution: number;
  isGap: boolean;
  levelsShort: number;
}
export interface ReadinessResult {
  studentId: string;
  editionId: string;
  /** null when the edition has no requirements catalogued */
  score: number | null;
  percent: number | null;
  totalWeight: number;
  lines: ReadinessLine[];
  gaps: ReadinessLine[];
  coreGaps: ReadinessLine[];
  ready: boolean;
}

import { roundHalfUp } from "./dates";

/** Competition rows overlaid by edition overrides and removals (rule 2). */
export function effectiveRequirements(data: Dataset, edition: Edition): EffectiveRequirement[] {
  const bySkill = new Map<string, Requirement>();
  const rows = data.requirements.filter((r) => r.competitionId === edition.competitionId && (r.editionId === null || r.editionId === edition.id));
  // competition rows first, then edition rows override them
  for (const r of rows.filter((x) => x.editionId === null)) bySkill.set(r.skillCode, r);
  for (const r of rows.filter((x) => x.editionId !== null)) bySkill.set(r.skillCode, r);
  const skillByCode = new Map(data.skills.map((s) => [s.code, s]));
  const out: EffectiveRequirement[] = [];
  for (const r of bySkill.values()) {
    if (r.removed) continue;
    const skill = skillByCode.get(r.skillCode);
    if (!skill) continue;
    out.push({ skill, level: r.level, weight: r.weight, core: r.core, inherited: r.editionId === null, requirementId: r.id });
  }
  return out.sort((a, b) => (a.skill.code < b.skill.code ? -1 : a.skill.code > b.skill.code ? 1 : 0));
}

/** Highest verified level per skill for one student, and the award that evidences it. */
export function earnedEvidence(awards: Award[], studentId: string): Map<string, Evidence> {
  const out = new Map<string, Evidence>();
  for (const a of awards) {
    if (a.studentId !== studentId || a.status !== "verified") continue;
    const cur = out.get(a.skillCode);
    if (!cur || a.level > cur.level || (a.level === cur.level && a.on > cur.on)) {
      out.set(a.skillCode, { level: a.level, awardId: a.id, source: a.source, confidence: SOURCE_CONFIDENCE[a.source], on: a.on, verifiedBy: a.verifiedBy, note: a.note });
    }
  }
  return out;
}

/** Pure: no data layer, so the formula is directly testable. */
export function computeReadiness(studentId: string, editionId: string, reqs: EffectiveRequirement[], earned: Map<string, Evidence>, threshold: number): ReadinessResult {
  let totalW = 0;
  let total = 0;
  const lines: ReadinessLine[] = reqs.map((req) => {
    const ev = earned.get(req.skill.code) ?? null;
    const level = ev ? ev.level : 0;
    const ratio = level / req.level;
    const contribution = req.weight * Math.min(ratio, 1);
    totalW += req.weight;
    total += contribution;
    return { req, earned: level, evidence: ev, ratio, contribution, isGap: level < req.level, levelsShort: Math.max(req.level - level, 0) };
  });
  const score = totalW > 0 ? roundHalfUp(total / totalW, 4) : null;
  const percent = score === null ? null : roundHalfUp(score * 100, 0);
  const byWeight = (a: ReadinessLine, b: ReadinessLine) => b.req.weight - a.req.weight || b.levelsShort - a.levelsShort || (a.req.skill.code < b.req.skill.code ? -1 : 1);
  const gaps = lines.filter((l) => l.isGap).sort(byWeight);
  lines.sort((a, b) => Number(!a.isGap) - Number(!b.isGap) || b.req.weight - a.req.weight || (a.req.skill.code < b.req.skill.code ? -1 : 1));
  const coreGaps = gaps.filter((g) => g.req.core);
  return { studentId, editionId, score, percent, totalWeight: totalW, lines, gaps, coreGaps, ready: score !== null && score >= threshold - 1e-9 && coreGaps.length === 0 };
}

export function readinessFor(data: Dataset, studentId: string, edition: Edition, threshold = data.settings.readinessThreshold): ReadinessResult {
  return computeReadiness(studentId, edition.id, effectiveRequirements(data, edition), earnedEvidence(data.awards, studentId), threshold);
}

export interface SharedGap {
  skill: Skill;
  level: number;
  weight: number;
  core: boolean;
  students: { studentId: string; earned: number; levelsShort: number; wouldUnblock: boolean }[];
  unblocks: number;
}

/**
 * Skills that appear in the most gap lists, ranked by how many students would become ready if that
 * one skill were closed at the required level (rule 3): they would reach the threshold and have no
 * other core gap left.
 */
export function sharedGaps(results: ReadinessResult[], threshold: number): SharedGap[] {
  const by = new Map<string, SharedGap>();
  for (const res of results) {
    if (res.score === null) continue;
    for (const line of res.gaps) {
      const code = line.req.skill.code;
      let e = by.get(code);
      if (!e) by.set(code, (e = { skill: line.req.skill, level: line.req.level, weight: line.req.weight, core: line.req.core, students: [], unblocks: 0 }));
      const gain = res.totalWeight ? (line.req.weight - line.contribution) / res.totalWeight : 0;
      const otherCore = res.coreGaps.some((g) => g.req.skill.code !== code);
      const unblocks = !res.ready && !otherCore && roundHalfUp(res.score + gain, 4) >= threshold - 1e-9;
      e.students.push({ studentId: res.studentId, earned: line.earned, levelsShort: line.levelsShort, wouldUnblock: unblocks });
      if (unblocks) e.unblocks++;
    }
  }
  return [...by.values()].sort((a, b) => b.unblocks - a.unblocks || b.students.length - a.students.length || b.weight - a.weight || (a.skill.code < b.skill.code ? -1 : 1));
}

export interface Cluster {
  missing: string[];
  skillsAway: number;
  studentIds: string[];
}
/** Not-yet-ready students grouped by their exact gap set: "these four are 2 skills away". */
export function readinessClusters(results: ReadinessResult[]): Cluster[] {
  const m = new Map<string, Cluster>();
  for (const res of results) {
    if (res.score === null || res.ready) continue;
    const key = res.gaps.map((g) => g.req.skill.code).sort();
    const k = key.join("|");
    let c = m.get(k);
    if (!c) m.set(k, (c = { missing: key, skillsAway: key.length, studentIds: [] }));
    c.studentIds.push(res.studentId);
  }
  return [...m.values()].sort((a, b) => a.skillsAway - b.skillsAway || b.studentIds.length - a.studentIds.length);
}
