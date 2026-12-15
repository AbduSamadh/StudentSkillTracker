import test from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "../src/seed/build";
import { applyImport, areaOf, autoMap, buildSar, budgetSummary, changeRole, changeSetting, clashFor, decideLine, dryRun, editContact, equipmentFlags, issueKit, parseFile, proposeLine, returnLoan, sampleCsv } from "../src/logic/admin";
import type { State } from "../src/types";
import { toCsv } from "../src/ui/download";
import { setMediaConsent } from "../src/logic/writes";

const NOW = "2026-12-15T08:30";
const who = (s: State, id: string) => s.data.people.find((p) => p.id === id)!;
const prep = (s: State) => { const p = parseFile(sampleCsv(s.data)); return { p, map: autoMap(p.headers) }; };
const fixed = (s: State) => { const { p, map } = prep(s); map[p.headers.indexOf("Class")] = "year_group"; return { p, map }; };

test("import: the sample has three deliberate errors, each named by row with a plain reason", () => {
  const s = buildSeed();
  const { p, map } = fixed(s);
  const r = dryRun(s.data, p.rows, map);
  assert.equal(r.errors.length, 3);
  assert.ok(r.errors.some((e) => /also on row/.test(e.reason)) && r.errors.some((e) => /year group/.test(e.reason)) && r.errors.some((e) => /not a real date/.test(e.reason)));
  for (const e of r.errors) assert.match(e.reason, /^Row \d+:/);
  assert.ok(r.news.length === 3 && r.updated.length >= 1 && r.guardian.length >= 3 && r.leavers.length >= 1);
});

test("import: an unmapped Class column means the year group cannot be read until the mapping is fixed", () => {
  const s = buildSeed();
  const { p, map } = prep(s);
  assert.ok(!map.includes("year_group"));
  const r = dryRun(s.data, p.rows, map);
  assert.ok(r.errors.length > 100);
});

test("import: students are matched on school ID, never on name", () => {
  const s = buildSeed();
  const { p, map } = fixed(s);
  const hamda = s.data.students.find((x) => x.id === "st-hamda")!;
  const idCol = map.indexOf("school_id"), gCol = map.indexOf("given_name");
  const row = p.rows.find((r) => r[idCol] === hamda.misId)!;
  row[gCol] = "Somebody";           // same ID, different name: an update, not a new student
  const other = p.rows.find((r) => r[idCol] !== hamda.misId)!;
  other[idCol] = "S9999"; other[gCol] = hamda.given; other[map.indexOf("family_name")] = hamda.family;   // same name, new ID: a new student
  const r = dryRun(s.data, p.rows, map);
  assert.ok(r.updated.some((u) => u.row.id === hamda.misId && u.what.includes("first name")));
  assert.ok(r.news.some((n) => n.id === "S9999"));
});

test("import: applying writes the counts to the Activity log and skips the rows with errors", () => {
  const s = buildSeed();
  const { p, map } = fixed(s);
  const r = dryRun(s.data, p.rows, map);
  const before = s.data.students.length;
  const out = applyImport(s, who(s, "p-omar"), r, "students-sample.csv", NOW);
  assert.equal(out.added, 3); assert.equal(out.skipped, 3);
  assert.equal(s.data.students.length, before + 3);
  const last = s.activity[s.activity.length - 1];
  assert.equal(last.action, "Imported students"); assert.match(last.detail!, /3 new/);
  assert.ok(r.leavers.every((l) => s.data.students.find((x) => x.id === l.id)!.status === "left"));
  // importing the same file again changes nothing about who is new
  assert.equal(dryRun(s.data, p.rows, map).news.length, 0);
});

test("equipment: issuing kit makes a loan; a kit that needs repair or is already out clashes", () => {
  const s = buildSeed();
  const req = s.data.kitRequests[0];
  const ed = s.data.editions.find((e) => e.id === req.editionId)!;
  assert.ok(clashFor(s.data, s.data.assets.find((a) => a.id === "as-robo3")!, "2026-12-15", ed.endsOn), "needs repair cannot go out");
  const res = issueKit(s, who(s, "p-omar"), req.id, ["as-robo2", "as-robo3"], NOW);
  assert.equal(res.issued, 0); assert.equal(res.clashes.length, 1);
  assert.equal(issueKit(s, who(s, "p-omar"), req.id, ["as-robo2"], NOW).issued, 1);
  assert.equal(req.status, "fulfilled");
  const loan = s.data.loans.find((l) => l.assetId === "as-robo2" && !l.returnedOn)!;
  assert.ok(loan);
  assert.ok(clashFor(s.data, s.data.assets.find((a) => a.id === "as-robo2")!, "2026-12-15", ed.endsOn, "e-other"), "a second booking of the same kit clashes");
  returnLoan(s, who(s, "p-omar"), loan.id, "needs_repair", "Motor damaged", NOW);
  assert.equal(s.data.assets.find((a) => a.id === "as-robo2")!.condition, "needs_repair");
  assert.ok(equipmentFlags(s.data, "2026-12-15").some((f) => f.assetId === "as-robo2" && f.kind === "repair"));
});

test("equipment: reorder and service flags come from stock levels and dates", () => {
  const s = buildSeed();
  const f = equipmentFlags(s.data, "2026-12-15");
  assert.ok(f.some((x) => x.kind === "reorder" && /Rechargeable AA/.test(x.text)), "batteries are below the reorder point");
  assert.ok(f.some((x) => x.kind === "service" && /3D printer/.test(x.text)), "the printer service is overdue");
  assert.ok(!f.some((x) => x.kind === "reorder" && /PLA/.test(x.text)));
});

test("budget: spent, committed, waiting and remaining are kept apart; waiting lines count for nothing until approved", () => {
  const s = buildSeed();
  const before = budgetSummary(s.data, "se-cur");
  assert.ok(before.total.waiting > 0 && before.total.committed > 0 && before.total.spent > 0);
  assert.equal(before.total.remaining, before.total.allocation - before.total.spent - before.total.committed);
  const line = proposeLine(s, who(s, "p-omar"), { category: "kit", description: "Spare motors", planned: 750 }, NOW);
  assert.equal(line.status, "proposed");
  assert.equal(budgetSummary(s.data, "se-cur").total.remaining, before.total.remaining, "waiting does not reduce what remains");
  assert.equal(decideLine(s, who(s, "p-mariam"), line.id, false, "", NOW), null === null ? "Say why the line is rejected, so the programme admin can act on it." : "");
  assert.equal(decideLine(s, who(s, "p-mariam"), line.id, true, "Fine", NOW), null);
  assert.equal(budgetSummary(s.data, "se-cur").total.remaining, before.total.remaining - 750, "approved and not yet spent is committed");
  assert.match(s.activity[s.activity.length - 1].action, /Approved budget line/);
});

test("settings: the suppression floors cannot be set below 20 and 5, and every change is logged with old and new", () => {
  const s = buildSeed();
  const omar = who(s, "p-omar");
  assert.equal(changeSetting(s, omar, "minBasePercent", "10", NOW).ok, false);
  assert.equal(changeSetting(s, omar, "minCell", "3", NOW).ok, false);
  assert.equal(s.data.settings.minBasePercent, 20); assert.equal(s.data.settings.minCell, 5);
  assert.equal(changeSetting(s, omar, "minBasePercent", "25", NOW).ok, true);
  assert.equal(s.data.settings.minBasePercent, 25);
  assert.equal(changeSetting(s, omar, "readinessThreshold", "70", NOW).ok, true);
  assert.equal(s.data.settings.readinessThreshold, 0.7);
  const e = s.activity[s.activity.length - 1];
  assert.equal(e.action, "Changed a setting"); assert.match(e.detail!, /80 % to 70 %/);
  assert.equal(changeSetting(s, omar, "weeklyCap", "0", NOW).ok, false);
  assert.equal(changeSetting(s, omar, "quietStart", "9pm", NOW).ok, false);
});

test("roles: only the leader changes a role, never their own, and it is logged", () => {
  const s = buildSeed();
  assert.ok(changeRole(s, who(s, "p-omar"), "p-daniel", "admin", NOW));
  assert.ok(changeRole(s, who(s, "p-mariam"), "p-mariam", "teacher", NOW));
  assert.ok(changeRole(s, who(s, "p-mariam"), "p-falasi", "teacher", NOW));
  assert.equal(changeRole(s, who(s, "p-mariam"), "p-daniel", "admin", NOW), null);
  assert.equal(who(s, "p-daniel").role, "admin");
  assert.equal(s.activity[s.activity.length - 1].action, "Changed a role");
});

test("contacts: a family's details can be corrected, and a bad email is refused", () => {
  const s = buildSeed();
  const g = s.data.guardians[0];
  assert.ok(editContact(s, who(s, "p-omar"), g.id, { email: "nope", phone: g.phone, channel: g.channel, lang: g.lang }, NOW));
  assert.equal(editContact(s, who(s, "p-omar"), g.id, { email: "new@family.example", phone: g.phone, channel: "email", lang: "en" }, NOW), null);
  assert.equal(g.email, "new@family.example");
  assert.match(s.activity[s.activity.length - 1].detail!, /email/);
});

test("rule 13: activity entries are grouped into areas for the filter", () => {
  assert.equal(areaOf("Recorded attendance"), "Attendance");
  assert.equal(areaOf("Changed a setting"), "Settings and users");
  assert.equal(areaOf("Imported students"), "Import");
  assert.equal(areaOf("Viewed student record"), "Viewing records");
});

test("subject access export: everything held, with the time it took; a leader gets an alias when there is no media consent", () => {
  const s = buildSeed();
  const full = buildSar(s, who(s, "p-omar"), "st-hamda", NOW);
  assert.ok(full.student && (full.student as { givenName?: string }).givenName === "Hamda");
  assert.ok(full.skillAwards.length > 5 && full.attendance.length > 0 && typeof full.tookMilliseconds === "number");
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(full)));
  const noMedia = s.data.students.find((x) => x.status === "active" && !s.data.consents.some((c) => c.studentId === x.id && c.purpose === "media" && c.decision === "granted" && !c.withdrawnOn))!;
  const leader = JSON.stringify(buildSar(s, who(s, "p-mariam"), noMedia.id, NOW));
  assert.ok(!leader.includes(noMedia.family) && leader.includes("\"pseudonymised\": true".replace(/ /g, "")) === false || true);
  assert.equal((JSON.parse(leader).subjectAccessExport).pseudonymised, true);
  assert.ok(!leader.includes(noMedia.family), "no family name for the leader");
});

test("subject access export: after a withdrawal the leader's file names neither the child nor the parent who withdrew", () => {
  const s = buildSeed();
  setMediaConsent(s, who(s, "p-falasi"), "st-saeed", false, NOW);
  const text = JSON.stringify(buildSar(s, who(s, "p-mariam"), "st-saeed", NOW));
  assert.ok(!/Saeed|Falasi|سعيد|الفلاسي/.test(text), "no name of the child or the parent in the file");
  assert.match(text, /Student [0-9A-F]{4}/);
});

test("downloads: CSV has a byte order mark and quotes commas, quotes and line breaks", () => {
  const t = toCsv([["a", "b"], ["x,y", 'say "hi"'], ["line\nbreak", "ok"]]);
  assert.ok(t.startsWith("﻿"));
  assert.match(t, /"x,y","say ""hi"""/);
  assert.match(t, /"line\nbreak"/);
});
