import test from "node:test";
import assert from "node:assert/strict";
import { evaluateFlags, syncFlags } from "../src/logic/flags";
import { performanceIndex } from "../src/logic/performance";
import { seed } from "./helpers";
import { DEMO_TODAY } from "../src/logic/dates";

// ---- Rule 4
test("rule 4: the seed raises the stretch, plateau and attendance flags it is built to show", () => {
  const { data } = seed();
  const f = evaluateFlags(data, DEMO_TODAY);
  const by = (k: string) => f.filter((x) => x.kind === k).map((x) => x.studentId);
  assert.deepEqual(by("stretch"), ["st-aarav"]);
  assert.deepEqual(by("plateau"), ["st-yousef"]);
  assert.equal(by("attendance").length, 1);
});
test("rule 4: plateau keeps its rule text and facts", () => {
  const { data } = seed();
  const y = evaluateFlags(data, DEMO_TODAY).find((x) => x.kind === "plateau")!;
  assert.match(y.rule, /No new verified skill award in 90 days of active enrolment despite continued participation/);
  const facts = y.facts as { windowDays: number; sessionsAttended: number; eventsEntered: number; lastVerifiedAwardOn: string };
  assert.equal(facts.windowDays, 90);
  assert.ok(facts.sessionsAttended > 0 && facts.eventsEntered >= 1);
  assert.ok(facts.lastVerifiedAwardOn < "2026-09-16");
  assert.match(y.explanation, /has earned no new verified skill since/);
});
test("rule 4: the plateau window comes from settings", () => {
  const { data } = seed();
  data.settings.plateauDays = 200;
  assert.equal(evaluateFlags(data, DEMO_TODAY).some((x) => x.kind === "plateau"), false);
  data.settings.plateauDays = 90;
  const y = data.students.find((s) => s.id === "st-yousef")!;
  data.awards.push({ id: "new", studentId: y.id, skillCode: "ROBO.CTRL.05", level: 2, on: "2026-12-01", source: "teacher", status: "verified", proposedBy: "p-sara", verifiedBy: "p-sara" });
  assert.equal(evaluateFlags(data, DEMO_TODAY).some((x) => x.kind === "plateau"), false, "a new verified award ends the plateau");
});
test("rule 4: stretch needs Advanced on every required skill for every current competition", () => {
  const { data } = seed();
  data.awards = data.awards.filter((a) => !(a.studentId === "st-aarav" && a.skillCode === "PROG.DBG.02"));
  assert.equal(evaluateFlags(data, DEMO_TODAY).some((x) => x.kind === "stretch"), false);
});
test("rule 4: attendance excludes excused sessions and needs six recorded sessions", () => {
  const { data } = seed();
  const f = evaluateFlags(data, DEMO_TODAY).find((x) => x.kind === "attendance")!;
  assert.match(f.rule, /Attendance below 60% across the last 6 recorded sessions \(excused absences excluded\)/);
  assert.ok((f.facts as { ratePercent: number }).ratePercent < 60);
});
test("rule 4: syncFlags raises, refreshes and resolves", () => {
  const { data } = seed();
  data.flags = [];
  let n = 0;
  assert.equal(syncFlags(data, DEMO_TODAY, () => `f${++n}`).length, 3);
  assert.equal(syncFlags(data, DEMO_TODAY, () => `f${++n}`).length, 0, "no duplicates on a second run");
  data.settings.plateauDays = 400;
  syncFlags(data, DEMO_TODAY, () => `f${++n}`);
  assert.ok(data.flags.find((f) => f.kind === "plateau")!.resolvedOn, "a flag that is no longer true is resolved");
});

// ---- Rule 5
test("rule 5: performance index follows 100·(0.72·(F−P)/(F−1) + 0.28·min(log10 F/log10 300, 1))·T", () => {
  assert.equal(performanceIndex(1, 300, 1).value, 100);
  assert.equal(performanceIndex(1, 1, 1).value, 72 + 28 * Math.min(Math.log10(1) / Math.log10(300), 1));
  const r = performanceIndex(4, 28, 0.84);
  const raw = 100 * (0.72 * (24 / 27) + 0.28 * (Math.log10(28) / Math.log10(300))) * 0.84;
  assert.equal(r.value, Math.round(raw * 100) / 100);
  assert.equal(r.components?.fieldScore, 0.5842);
  assert.equal(performanceIndex(28, 28, 1).value, Math.round(100 * 0.28 * (Math.log10(28) / Math.log10(300)) * 100) / 100);
});
test("rule 5: a result without field size is flagged, has no index and is not guessed", () => {
  const r = performanceIndex(25, null, 0.75);
  assert.equal(r.value, null);
  assert.deepEqual(r.flags, ["missing_field_size"]);
  assert.deepEqual(performanceIndex(null, 20, 1).flags, ["missing_placement"]);
  assert.deepEqual(performanceIndex(30, 20, 1).flags, ["placement_exceeds_field_size"]);
});
test("rule 5: the seed has exactly one result with no field size, and it is flagged", () => {
  const { data } = seed();
  const bad = data.results.filter((r) => r.fieldSize === null);
  assert.equal(bad.length, 1);
  assert.equal(bad[0].index, null);
  assert.deepEqual(bad[0].flags, ["missing_field_size"]);
  assert.ok(data.results.filter((r) => r.fieldSize !== null).every((r) => r.index !== null));
});
