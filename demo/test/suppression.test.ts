import test from "node:test";
import assert from "node:assert/strict";
import * as sup from "../src/logic/suppression";
import { Namer, findLeaks, fullName, hasConsent, communicationsBlocked } from "../src/logic/consent";
import { seed } from "./helpers";
import { evaluateFlags, factsLine } from "../src/logic/flags";
import { DEMO_TODAY } from "../src/logic/dates";

// ---- Rule 6
test("rule 6: no percentage on a base under 20", () => {
  const f = sup.percent(10, 19, undefined, { label: "x" });
  assert.equal(f.withheld, true); assert.equal(f.rule, "base"); assert.equal(f.value, null);
  assert.match(f.reason!, /base of 19 students is below the minimum of 20/);
  assert.equal(sup.percent(10, 20, undefined, { label: "x" }).value, 50);
});
test("rule 6: any cell under 5 is withheld", () => {
  const f = sup.percent(3, 60, undefined, { label: "x" });
  assert.equal(f.withheld, true); assert.equal(f.rule, "cell");
  assert.equal(sup.percent(0, 60, undefined, { label: "x" }).value, 0, "zero is not a small cell");
  const c = sup.count(4, undefined, { label: "x" });
  assert.equal(c.withheld, true); assert.equal(sup.display(c), "Withheld");
  assert.equal(sup.count(5, undefined, { label: "x" }).value, 5);
});
test("rule 6: the complement of a withheld cell is withheld too", () => {
  const f = sup.percent(57, 60, undefined, { label: "x" });
  assert.equal(f.withheld, true); assert.equal(f.rule, "remainder");
  const g = sup.suppressCells([3, 40, 12, 9]);
  assert.deepEqual(g.withheld, [true, false, false, true], "the next smallest cell goes too, so 3 cannot be found by subtraction");
  assert.deepEqual(g.reasons, ["cell", null, null, "remainder"]);
});
test("rule 6: the floors cannot be set below 20 and 5", () => {
  assert.deepEqual(sup.limits({ minBasePercent: 3, minCell: 1 }), { minBasePercent: 20, minCell: 5 });
  assert.deepEqual(sup.limits({ minBasePercent: 30, minCell: 8 }), { minBasePercent: 30, minCell: 8 });
  assert.equal(sup.percent(10, 19, { minBasePercent: 5, minCell: 1 }, { label: "x" }).withheld, true);
});
test("rule 6: withheld figures are listed with the reason, never silently dropped", () => {
  const w = new sup.Withheld();
  w.figure(sup.count(2, undefined, { label: "Year 13 girls in AI" }));
  w.figure(sup.count(30, undefined, { label: "Year 9 boys" }));
  assert.equal(w.items.length, 1);
  assert.equal(w.items[0].label, "Year 13 girls in AI");
  assert.match(w.items[0].reason, /fewer than 5 students/);
});
test("rule 6 (story): Year 13 girls in AI is a withheld cell", () => {
  const { data } = seed();
  const n = data.students.filter((s) => s.year === 13 && s.gender === "F" && data.memberships.some((m) => m.studentId === s.id && m.squadId === "sq-ai")).length;
  assert.ok(n > 0 && n < 5);
  assert.equal(sup.count(n, undefined, { label: "Y13 girls, AI" }).withheld, true);
});

// ---- Rule 7
test("rule 7: a student without media consent is replaced by a stable alias", () => {
  const { data } = seed();
  const noc = data.flags.find((f) => f.kind === "attendance")!.studentId;
  const yousef = data.students.find((s) => s.id === noc)!;
  assert.equal(hasConsent(data, yousef, "media"), false);
  const hamda = data.students.find((s) => s.id === "st-hamda")!;
  assert.equal(hasConsent(data, hamda, "media"), true);
  const nm = new Namer(data);
  assert.equal(nm.name("st-hamda"), "Hamda Al Falasi");
  const a = nm.name(noc);
  assert.match(a, /^Student [0-9A-F]{4} \(no media consent\)$/);
    assert.equal(new Namer(data).name(noc), a, "the alias is the same in every document");
  assert.equal(nm.name(noc), a, "same alias within one document");
  assert.equal(nm.pseudonymised(), true);
});
test("rule 7: about 15% of the school has no media consent", () => {
  const { data } = seed();
  const none = data.students.filter((s) => !hasConsent(data, s, "media")).length;
  assert.ok(none / data.students.length > 0.1 && none / data.students.length < 0.22, `${none} of ${data.students.length}`);
});
test("rule 7: no generated text names a student without media consent", () => {
  const { data } = seed();
  const nm = new Namer(data);
  const lines = evaluateFlags(data, DEMO_TODAY).map((f) => `${nm.name(f.studentId)}: ${f.rule}. ${factsLine(f)}`);
  const text = lines.join("\n");
  assert.deepEqual(findLeaks(data, text), []);
  assert.ok(/Student [0-9A-F]{4} \(no media consent\)/.test(text));
  assert.ok(text.includes("Aarav"), "students with consent are named");
  // free text that slipped a real name in is cleaned by redact()
  const nocId = data.flags.find((f) => f.kind === "attendance")!.studentId;
  const dirty = `Note about ${fullName(data.students.find((s) => s.id === nocId)!)} and ${fullName(data.students.find((s) => s.id === "st-hamda")!)}.`;
  assert.notDeepEqual(findLeaks(data, dirty), []);
  assert.deepEqual(findLeaks(data, nm.redact(dirty)), []);
  assert.ok(nm.redact(dirty).includes("Hamda Al Falasi"));
});
test("rule 7: withdrawing media consent pseudonymises the student in the next document", () => {
  const { data } = seed();
  const saeed = data.students.find((s) => s.id === "st-saeed")!;
  assert.equal(new Namer(data).name(saeed.id), "Saeed Al Falasi");
  const c = data.consents.find((x) => x.studentId === saeed.id && x.purpose === "media")!;
  c.withdrawnOn = "2026-12-15T09:00";
  assert.match(new Namer(data).name(saeed.id), /no media consent/);
});
test("consent: a withdrawal blocks the next send (seed, beat 10)", () => {
  const { data } = seed();
  const w = data.consents.find((c) => c.purpose === "communications" && c.withdrawnOn)!;
  assert.equal(communicationsBlocked(data, w.studentId, w.guardianId!), true);
  assert.equal(data.deliveries.find((d) => d.status === "blocked_consent")?.guardianId, w.guardianId);
});
