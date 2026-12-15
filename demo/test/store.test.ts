import test from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "../src/seed/build";
import { change, logActivity, readStudentRecord, sendToOutbox, undoLast, getState, reset } from "../src/store";

const sara = () => buildSeed().data.people.find((p) => p.id === "p-sara")!;

// ---- Rule 13
test("rule 13: every read of a student record writes an Activity log entry", () => {
  const s = buildSeed();
  const before = s.activity.length;
  const st = readStudentRecord(s, sara(), "st-hamda");
  assert.equal(st?.given, "Hamda");
  assert.equal(s.activity.length, before + 1);
  const e = s.activity[s.activity.length - 1];
  assert.equal(e.action, "Viewed student record");
  assert.equal(e.subject, "Hamda Al Falasi");
  assert.equal(e.actorId, "p-sara");
  assert.match(e.at, /^2026-12-15T\d\d:\d\d$/);
  readStudentRecord(s, sara(), "st-yousef");
  assert.equal(s.activity.length, before + 2, "each read is its own entry");
});
test("rule 13: every change writes an entry, and can be undone", () => {
  const s = getState();
  const before = s.activity.length;
  const n = s.data.awards.length;
  change(s, sara(), "Recorded a skill", "Hamda Al Falasi", () => { s.data.awards.push({ ...s.data.awards[0], id: "new-award" }); }, "Nested loops, level 3");
  assert.equal(s.data.awards.length, n + 1);
  assert.equal(s.activity.length, before + 1);
  assert.equal(s.activity[s.activity.length - 1].action, "Recorded a skill");
  assert.ok(undoLast());
  assert.equal(getState().data.awards.length, n);
  assert.equal(getState().activity.length, before);
});
test("rule 13: the seed already carries about forty earlier entries", () => {
  const s = buildSeed();
  assert.ok(s.activity.length >= 38 && s.activity.length <= 45, String(s.activity.length));
});
test("outbox: what the model sends is stored for reading, never sent", () => {
  const s = buildSeed();
  const o = sendToOutbox(s, { channel: "email", to: "k@example", lang: "en", status: "Delivered", subject: "Hello", body: "Body" });
  assert.equal(o.read, false);
  assert.equal(s.outbox.length, 1);
});
test("reset restores the seed", () => {
  const s = getState();
  logActivity(s, sara(), "Test", "x");
  reset();
  assert.equal(getState().activity.some((a) => a.action === "Test"), false);
});
test("the seed is deterministic", () => {
  assert.equal(JSON.stringify(buildSeed()), JSON.stringify(buildSeed()));
});
