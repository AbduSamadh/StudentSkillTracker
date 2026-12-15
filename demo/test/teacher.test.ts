import test from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "../src/seed/build";
import { applyWrite, approveAward, checkFlagsAgain, createMessage, recordResult, rejectAward, removeRequirement, resolveFlag, setRequirement, submitWrite, syncQueue, suggestCompetition } from "../src/logic/writes";
import { effectiveRequirements, earnedEvidence, readinessFor } from "../src/logic/readiness";
import { squadReadiness } from "../src/logic/recommendations";
import type { Write } from "../src/types";

const fresh = () => buildSeed();
const sara = (s: ReturnType<typeof fresh>) => s.data.people.find((p) => p.id === "p-sara")!;
const att = (key: string, status: "absent" | "late" = "absent"): Write => ({ key, kind: "attendance", actorId: "p-sara", at: "2026-12-15T09:00", label: "Register", payload: { squadId: "sq-roboA", date: "2026-12-15", start: "15:30", end: "17:00", location: "STEM Lab 2", skillCodes: [], records: [{ studentId: "st-hamda", status: "present" }, { studentId: "st-001", status }] } });
const skill = (key: string): Write => ({ key, kind: "skill", actorId: "p-sara", at: "2026-12-15T09:05", label: "Skill", payload: { studentIds: ["st-hamda"], skillCode: "ROBO.CTRL.02", level: 3, on: "2026-12-15" } });

// ---- Rule 14
test("rule 14: with no signal writes wait on the device, in order, and nothing is applied yet", () => {
  const s = fresh();
  const sessions = s.data.sessions.length, awards = s.data.awards.length;
  assert.equal(submitWrite(s, att("k1"), true), "queued");
  assert.equal(submitWrite(s, skill("k2"), true), "queued");
  assert.deepEqual(s.queue.map((w) => w.key), ["k1", "k2"]);
  assert.equal(s.data.sessions.length, sessions);
  assert.equal(s.data.awards.length, awards);
});
test("rule 14: syncing applies the queue in order, and replaying it creates no duplicates", () => {
  const s = fresh();
  const base = { sessions: s.data.sessions.length, awards: s.data.awards.length, activity: s.activity.length };
  const writes = [att("k1"), skill("k2")];
  for (const w of writes) submitWrite(s, w, true);
  const first = syncQueue(s);
  assert.deepEqual(first, { applied: 2, skipped: 0 });
  assert.equal(s.queue.length, 0);
  const snapshot = JSON.stringify(s.data);
  const acts = s.activity.length;
  assert.equal(s.data.awards.length, base.awards + 1);
  assert.equal(s.activity.length, base.activity + 2);
  // the same writes arrive again (a retry, or a second device): nothing changes
  for (const w of writes) submitWrite(s, structuredClone(w), true);
  const second = syncQueue(s);
  assert.deepEqual(second, { applied: 0, skipped: 2 });
  assert.equal(JSON.stringify(s.data), snapshot);
  assert.equal(s.activity.length, acts);
  assert.equal(applyWrite(s, writes[0]), false);
});
test("rule 14: a register replaces the earlier one for the same session instead of adding a second", () => {
  const s = fresh();
  const n = s.data.sessions.length;
  assert.equal(submitWrite(s, att("a", "absent"), false), "applied");
  assert.equal(s.data.sessions.length, n, "today's planned session is reused");
  assert.equal(submitWrite(s, att("b", "late"), false), "applied");
  const sess = s.data.sessions.find((x) => x.squadId === "sq-roboA" && x.date === "2026-12-15")!;
  const recs = s.data.attendance.filter((a) => a.sessionId === sess.id);
  assert.equal(recs.length, 2);
  assert.equal(recs.find((r) => r.studentId === "st-001")!.status, "late");
});
test("rule 14: with signal a write is applied at once", () => {
  const s = fresh();
  assert.equal(submitWrite(s, skill("z"), false), "applied");
  assert.equal(submitWrite(s, skill("z"), false), "duplicate");
  assert.equal(earnedEvidence(s.data.awards, "st-hamda").get("ROBO.CTRL.02")?.level, 3);
});
test("record skills: a verified award raises readiness and names the teacher", () => {
  const s = fresh();
  const fin = s.data.editions.find((e) => e.id === "e-grc-final")!;
  assert.equal(readinessFor(s.data, "st-hamda", fin).ready, false);
  submitWrite(s, skill("q"), false);
  const after = readinessFor(s.data, "st-hamda", fin);
  assert.equal(after.ready, true);
  assert.equal(earnedEvidence(s.data.awards, "st-hamda").get("ROBO.CTRL.02")!.verifiedBy, "p-sara");
  assert.ok(s.activity.some((a) => a.action === "Recorded a skill"));
});

// ---- Rule 11
test("rule 11: proposed awards (rubric and self-assessment) do not count until a teacher approves them", () => {
  const s = fresh();
  const proposed = s.data.awards.filter((a) => a.status === "proposed");
  assert.ok(proposed.length >= 15);
  assert.ok(proposed.some((a) => a.source === "self" && a.studentId === "st-aarav"));
  const self = proposed.find((a) => a.source === "self")!;
  assert.equal(earnedEvidence(s.data.awards, "st-aarav").has(self.skillCode), false);
  assert.equal(approveAward(s, self.id, sara(s), 4), true);
  const ev = earnedEvidence(s.data.awards, "st-aarav").get(self.skillCode)!;
  assert.equal(ev.level, 4, "the level can be changed on approval");
  assert.equal(ev.verifiedBy, "p-sara", "the approver's name is recorded");
  assert.equal(ev.confidence, "low", "a self-assessment stays low confidence");
  assert.equal(approveAward(s, self.id, sara(s)), false, "approving twice does nothing");
});
test("rule 11: a rejected suggestion never counts", () => {
  const s = fresh();
  const rub = s.data.awards.find((a) => a.status === "proposed" && a.source === "rubric")!;
  assert.equal(rejectAward(s, rub.id), true);
  assert.equal(s.data.awards.find((a) => a.id === rub.id)!.status, "rejected");
  assert.equal(earnedEvidence(s.data.awards, rub.studentId).get(rub.skillCode)?.awardId === rub.id, false);
});

// ---- Rule 5
test("rule 5: a recorded result gets a performance index and rubric scores above threshold propose skills", () => {
  const s = fresh();
  const proposedBefore = s.data.awards.filter((a) => a.status === "proposed").length;
  const { result, proposed } = recordResult(s, sara(s), { editionId: "e-scrim", squadId: "sq-roboA", entryName: "Robotics A", studentIds: ["st-hamda", "st-001"], placement: 1, fieldSize: 6, rubric: { robot_design: 4, programming: 2, strategy: 3, core_values: 4 } });
  assert.equal(result.index, 62 * 0 + Math.round(100 * (0.72 * 1 + 0.28 * (Math.log10(6) / Math.log10(300))) * 0.62 * 100) / 100);
  assert.deepEqual(result.flags, []);
  assert.equal(proposed.length, 6, "three criteria at 75% or more, for two students");
  assert.ok(proposed.every((a) => a.status === "proposed" && a.level === 3 && a.source === "rubric"));
  assert.equal(s.data.awards.filter((a) => a.status === "proposed").length, proposedBefore + 6);
});
test("rule 5: an empty field size gives the data-quality flag and no performance index", () => {
  const s = fresh();
  const { result } = recordResult(s, sara(s), { editionId: "e-scrim", entryName: "x", studentIds: ["st-hamda"], placement: 3, fieldSize: null, rubric: {} });
  assert.equal(result.index, null);
  assert.deepEqual(result.flags, ["missing_field_size"]);
});

// ---- Rule 3 through the squad view, after a change
test("rule 3: closing the top shared gap makes the squad ready, and the ranking updates", () => {
  const s = fresh();
  const q = () => squadReadiness(s.data, "sq-roboA", "2026-12-15").editions.find((e) => e.edition.id === "e-grc-cur")!;
  const before = q().readyCount;
  const four = q().clusters.find((c) => c.missing.length === 2)!.studentIds;
  submitWrite(s, { key: "g", kind: "skill", actorId: "p-sara", at: "2026-12-15T09:00", label: "x", payload: { studentIds: four, skillCode: "ROBO.CTRL.01", level: 3, on: "2026-12-15" } }, false);
  assert.equal(q().readyCount, before + 4);
  assert.notEqual(q().gaps[0].skill.code, "ROBO.CTRL.01");
});

// ---- Competitions, flags, messages
test("requirements: edition removal and override do not touch the competition", () => {
  const s = fresh();
  const ed = s.data.editions.find((e) => e.id === "e-grc-cur")!;
  removeRequirement(s, "c-grc", ed.id, "COL.TEAM.01");
  assert.equal(effectiveRequirements(s.data, ed).some((r) => r.skill.code === "COL.TEAM.01"), false);
  assert.equal(effectiveRequirements(s.data, s.data.editions.find((e) => e.id === "e-scrim")!).some((r) => r.skill.code === "COL.TEAM.01"), true);
  setRequirement(s, "c-grc", ed.id, "PROG.COND.03", 4, 2, true);
  const r = effectiveRequirements(s.data, ed).find((x) => x.skill.code === "PROG.COND.03")!;
  assert.deepEqual([r.level, r.weight, r.core, r.inherited], [4, 2, true, false]);
});
test("flags: marked as dealt with stays quiet; the note and name are kept", () => {
  const s = fresh();
  const f = s.data.flags.find((x) => x.kind === "plateau")!;
  resolveFlag(s, f.id, sara(s), "Talked to him", "2026-12-15");
  checkFlagsAgain(s, "2026-12-15");
  assert.equal(s.data.flags.filter((x) => x.kind === "plateau" && !x.resolvedOn).length, 0);
  assert.equal(s.data.flags.find((x) => x.id === f.id)!.note, "Talked to him");
});
test("competitions: a teacher's suggestion is proposed; an admin's is active", () => {
  const s = fresh();
  const c = suggestCompetition(s, sara(s), { name: "X", organiser: "Y", discipline: "Coding", tier: "school", format: "team", note: undefined });
  assert.equal(c.status, "proposed");
  assert.equal(suggestCompetition(s, s.data.people.find((p) => p.id === "p-omar")!, { name: "Z", organiser: "Y", discipline: "Coding", tier: "school", format: "team", note: undefined }).status, "active");
});
test("rule 8 (drafting side): negative types become personal handoffs, others wait for an approver", () => {
  const s = fresh();
  const d = createMessage(s, sara(s), { type: "logistics", squadIds: ["sq-roboA"], studentIds: ["st-hamda"], editionId: "e-grc-cur", variables: { meet_time: "06:45", pickup_time: "17:30", kit_list: "Lunch" } }, "2026-12-15T09:00");
  assert.equal(d.status, "draft");
  assert.equal(s.data.deliveries.some((x) => x.messageId === d.id), false, "nothing is queued for sending");
  const n = createMessage(s, sara(s), { type: "attendance_concern", squadIds: ["sq-sci"], studentIds: ["st-hamda"], variables: {} }, "2026-12-15T09:00");
  assert.equal(n.status, "manual_handoff");
});
