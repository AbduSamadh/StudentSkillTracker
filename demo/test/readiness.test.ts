import test from "node:test";
import assert from "node:assert/strict";
import { computeReadiness, effectiveRequirements, earnedEvidence, readinessFor, sharedGaps, readinessClusters, type EffectiveRequirement } from "../src/logic/readiness";
import { aw, mini, rq, seed, sk } from "./helpers";
import { squadReadiness } from "../src/logic/recommendations";

const req = (code: string, level: number, weight: number, core = false): EffectiveRequirement => ({ skill: sk(code), level, weight, core, inherited: true, requirementId: code });

// ---- Rule 1
test("rule 1: readiness is Σ w·min(earned/required,1) / Σ w × 100", () => {
  const reqs = [req("A", 3, 3), req("B", 2, 1), req("C", 4, 2)];
  const earned = earnedEvidence([aw("s", "A", 3, "2026-10-01"), aw("s", "B", 1, "2026-10-01")], "s");
  const r = computeReadiness("s", "e", reqs, earned, 0.8);
  // A: 3·1 = 3, B: 1·0.5 = 0.5, C: 0 → 3.5 / 6
  assert.equal(r.totalWeight, 6);
  assert.equal(r.score, 0.5833);
  assert.equal(r.percent, 58);
});
test("rule 1: a level above the requirement does not earn extra (min with 1)", () => {
  const r = computeReadiness("s", "e", [req("A", 2, 1)], earnedEvidence([aw("s", "A", 4, "2026-10-01")], "s"), 0.8);
  assert.equal(r.percent, 100);
});
test("rule 1: percent is rounded half up to a whole number", () => {
  const reqs = [req("A", 4, 1), req("B", 4, 1)];
  const r = computeReadiness("s", "e", reqs, earnedEvidence([aw("s", "A", 4, "2026-10-01"), aw("s", "B", 1, "2026-10-01")], "s"), 0.5);
  assert.equal(r.score, 0.625);
  assert.equal(r.percent, 63);
  const r2 = computeReadiness("s", "e", [req("A", 8 as never, 1), req("B", 8 as never, 1)], earnedEvidence([aw("s", "A", 4, "2026-10-01"), aw("s", "B", 4, "2026-10-01")], "s"), 0.5);
  assert.equal(r2.percent, 50);
});
test("rule 1: only verified, non-revoked awards count", () => {
  const awards = [aw("s", "A", 3, "2026-10-01", "proposed"), aw("s", "A", 3, "2026-10-02", "rejected"), aw("s", "A", 3, "2026-10-03", "revoked"), aw("s", "B", 2, "2026-10-03", "verified")];
  const ev = earnedEvidence(awards, "s");
  assert.equal(ev.has("A"), false);
  assert.equal(ev.get("B")?.level, 2);
});
test("rule 1: highest level wins, and the latest award on a tie", () => {
  const awards = [aw("s", "A", 3, "2026-09-01", "verified", "old"), aw("s", "A", 2, "2026-11-01", "verified", "lower-later"), aw("s", "A", 3, "2026-10-01", "verified", "tie-later")];
  const ev = earnedEvidence(awards, "s").get("A")!;
  assert.equal(ev.level, 3);
  assert.equal(ev.awardId, "tie-later");
});
test("rule 1: an essential requirement below its level means not ready whatever the score", () => {
  const reqs = [req("core", 3, 1, true), req("other", 2, 9)];
  const earned = earnedEvidence([aw("s", "other", 4, "2026-10-01"), aw("s", "core", 2, "2026-10-01")], "s");
  const r = computeReadiness("s", "e", reqs, earned, 0.8);
  assert.ok(r.score! >= 0.8, `score ${r.score} is above the threshold`);
  assert.equal(r.ready, false);
  assert.equal(r.coreGaps.length, 1);
  const met = computeReadiness("s", "e", reqs, earnedEvidence([aw("s", "other", 4, "2026-10-01"), aw("s", "core", 3, "2026-10-01")], "s"), 0.8);
  assert.equal(met.ready, true);
});
test("rule 1: the threshold comes from settings (default 80%)", () => {
  const { data, edition } = mini(["A", "B"], [rq("c-x", null, "A", 4, 4), rq("c-x", null, "B", 4, 1)], [aw("s1", "A", 4, "2026-10-01"), aw("s1", "B", 2, "2026-10-01")]);
  assert.equal(data.settings.readinessThreshold, 0.8);
  const res = readinessFor(data, "s1", edition);
  assert.equal(res.percent, 90);
  assert.equal(res.ready, true);
  data.settings.readinessThreshold = 0.95;
  assert.equal(readinessFor(data, "s1", edition, data.settings.readinessThreshold).ready, false);
});
test("rule 1: no requirements catalogued gives no score", () => {
  const r = computeReadiness("s", "e", [], new Map(), 0.8);
  assert.equal(r.score, null);
  assert.equal(r.ready, false);
});
test("rule 1: every line names the award behind it (story: Hamda, National Final)", () => {
  const { data } = seed();
  const fin = data.editions.find((e) => e.id === "e-grc-final")!;
  const res = readinessFor(data, "st-hamda", fin);
  assert.equal(res.ready, false);
  assert.equal(res.percent, 89);
  assert.deepEqual(res.coreGaps.map((g) => g.req.skill.code), ["ROBO.CTRL.02"]);
  for (const l of res.lines.filter((x) => x.earned > 0)) assert.ok(l.evidence?.awardId, `${l.req.skill.code} names its award`);
});

// ---- Rule 2
test("rule 2: edition requirements are the competition's, overlaid by edition overrides and removals", () => {
  const reqs = [rq("c-x", null, "A", 2, 1), rq("c-x", null, "B", 3, 2, true), rq("c-x", null, "C", 2, 1), rq("c-x", "ed-x", "B", 4, 5, true), rq("c-x", "ed-x", "C", 2, 1, false, true), rq("c-x", "ed-x", "D", 1, 1), rq("c-x", "other-edition", "A", 4, 9)];
  const { data, edition } = mini(["A", "B", "C", "D"], reqs, []);
  const eff = effectiveRequirements(data, edition);
  assert.deepEqual(eff.map((e) => e.skill.code), ["A", "B", "D"]); // C removed
  const b = eff.find((e) => e.skill.code === "B")!;
  assert.equal(b.level, 4); assert.equal(b.weight, 5); assert.equal(b.inherited, false);
  assert.equal(eff.find((e) => e.skill.code === "A")!.inherited, true);
  assert.equal(eff.find((e) => e.skill.code === "A")!.level, 2); // not the other edition's override
});
test("rule 2: the National Final adds proportional control and raises autonomy (seed)", () => {
  const { data } = seed();
  const q = effectiveRequirements(data, data.editions.find((e) => e.id === "e-grc-cur")!);
  const f = effectiveRequirements(data, data.editions.find((e) => e.id === "e-grc-final")!);
  assert.equal(q.length, 10); assert.equal(f.length, 11);
  assert.equal(f.find((r) => r.skill.code === "ROBO.CTRL.05")!.level, 4);
  assert.equal(q.find((r) => r.skill.code === "ROBO.CTRL.05")!.level, 3);
});

// ---- Rule 3
test("rule 3: shared gaps rank by how many students closing the skill would make ready", () => {
  const reqs = [req("big", 3, 6, true), req("small", 3, 1), req("base", 3, 3)];
  const mk = (id: string, lv: Record<string, number>) => computeReadiness(id, "e", reqs, new Map(Object.entries(lv).filter(([, v]) => v > 0).map(([k, v]) => [k, { level: v, awardId: id + k, source: "teacher" as const, confidence: "high" as const, on: "2026-10-01" }])), 0.8);
  // s1, s2 miss only "big"; s3 misses "big" and "small"; s4 misses only "small" (0.9 ready already)
  const results = [mk("s1", { small: 3, base: 3 }), mk("s2", { small: 3, base: 3 }), mk("s3", { base: 3 }), mk("s4", { big: 3, base: 3 })];
  const gaps = sharedGaps(results, 0.8);
  assert.equal(gaps[0].skill.code, "big");
  assert.equal(gaps[0].unblocks, 3); // s1, s2 and s3 (small then only costs 10%, so s3 clears 0.8 once big is closed)
  assert.equal(gaps.find((g) => g.skill.code === "small")!.unblocks, 0);
});
test("rule 3: a student with another essential gap is not unblocked by closing one skill", () => {
  const reqs = [req("c1", 3, 3, true), req("c2", 3, 3, true), req("x", 3, 4)];
  const full = new Map([["x", { level: 3, awardId: "a", source: "teacher" as const, confidence: "high" as const, on: "2026-10-01" }]]);
  const res = computeReadiness("s", "e", reqs, full, 0.5);
  const gaps = sharedGaps([res], 0.5);
  assert.deepEqual(gaps.map((g) => g.unblocks), [0, 0]);
  assert.equal(readinessClusters([res])[0].skillsAway, 2);
});
test("rule 3 (story): in Robotics A, closing ROBO.CTRL.01 unblocks the four seniors", () => {
  const { data } = seed();
  const sr = squadReadiness(data, "sq-roboA", "2026-12-15");
  const q = sr.editions.find((e) => e.edition.id === "e-grc-cur")!;
  assert.equal(q.gaps[0].skill.code, "ROBO.CTRL.01");
  assert.equal(q.gaps[0].unblocks, 4);
  const four = q.clusters.find((c) => c.missing.join() === "ROBO.CTRL.01,ROBO.CTRL.05")!;
  assert.equal(four.studentIds.length, 4);
  assert.equal(four.skillsAway, 2);
  assert.ok(sr.focus[0].text.includes("would make 4 ready"));
});
