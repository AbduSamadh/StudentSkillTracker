import test from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "../src/seed/build";
import { channelFor, gate, gateSummary, inQuietHours, releaseMessage, sendEmergency, simulateDelivery, emergencyAudience } from "../src/logic/messaging";
import { approveTemplate, createMessage, previewMessage, renderFor, setMediaConsent, decideTravel, resolveAudience, hasNegativeTone } from "../src/logic/writes";
import { aliasOf, shownName, Namer, findLeaks } from "../src/logic/consent";
import { portalOpen } from "../src/logic/access";
import { studentRows, listFilters } from "../src/views/students";
import { studentHome, } from "../src/views/home";
import { parentHome, portalForm } from "../src/views/portal";
import { squadView } from "../src/views/squads";
import { flagsView } from "../src/views/flags";
import { studentView } from "../src/views/student";
import type { State } from "../src/types";
import type { Ctx } from "../src/views/ctx";

const person = (s: State, id: string) => s.data.people.find((p) => p.id === id)!;
const ctx = (s: State, id: string, lang: "en" | "ar" = "en"): Ctx => ({ state: s, data: s.data, me: person(s, id), today: "2026-12-15", lang });
const NOW = "2026-12-15T08:30", NIGHT = "2026-12-15T21:15";
const qualifierAudience = (s: State) => s.data.messages.find((m) => m.id === "m3")!.studentIds;

// ---- Rule 8: the gate, per recipient, with a plain reason for each
test("rule 8: the gate names every blocked family and the reason, all five kinds", () => {
  const s = buildSeed();
  const rows = gate(s, { type: "logistics", studentIds: qualifierAudience(s), at: NOW });
  const by = (st: string) => rows.filter((r) => r.status === st);
  assert.ok(by("blocked_consent").length >= 1, "consent withdrawn");
  assert.match(by("blocked_consent")[0].reason, /Consent withdrawn/);
  assert.ok(by("blocked_opt_out").length >= 1, "opted out of the category");
  assert.match(by("blocked_opt_out")[0].reason, /stopped event arrangements messages/);
  assert.ok(by("no_contact").length >= 1, "no contact on file");
  assert.match(by("no_contact")[0].reason, /No contact on file/);
  assert.ok(by("throttled").length >= 1, "weekly cap");
  assert.match(by("throttled")[0].reason, /cap is 3/);
  assert.ok(by("send").length > 5);
  assert.equal(rows.filter((r) => r.status === "send" && r.oneAway).length >= 1, true, "one family is one message away from the cap");
  const night = gate(s, { type: "logistics", studentIds: qualifierAudience(s), at: NIGHT });
  assert.ok(night.filter((r) => r.status === "held_quiet_hours").length > 5, "quiet hours hold the rest");
  assert.match(night.find((r) => r.status === "held_quiet_hours")!.reason, /held until 07:00/);
  assert.equal(night.filter((r) => r.status === "send").length, 0);
  assert.equal(rows.every((r) => r.reason.length > 10), true);
});
test("rule 8: quiet hours wrap midnight and can be set by the guardian", () => {
  assert.equal(inQuietHours("21:15", "20:00", "07:00"), true);
  assert.equal(inQuietHours("06:59", "20:00", "07:00"), true);
  assert.equal(inQuietHours("07:00", "20:00", "07:00"), false);
  assert.equal(inQuietHours("12:00", "20:00", "07:00"), false);
  const s = buildSeed();
  const g = s.data.guardians.find((x) => x.id === "g-sharma")!;
  g.quiet = { start: "08:00", end: "09:00" };
  const r = gate(s, { type: "logistics", studentIds: ["st-aarav"], at: NOW });
  assert.equal(r[0].status, "held_quiet_hours");
  assert.match(r[0].reason, /until 09:00/);
});
test("rule 8: a category opt-out blocks, and emergency cannot be opted out of", () => {
  const s = buildSeed();
  s.data.guardians.find((g) => g.id === "g-sharma")!.optOuts.push("logistics", "emergency");
  assert.equal(gate(s, { type: "logistics", studentIds: ["st-aarav"], at: NOW })[0].status, "blocked_opt_out");
  assert.equal(gate(s, { type: "emergency", studentIds: ["st-aarav"], at: NOW, emergency: true })[0].status, "send");
});
test("rule 8: emergency skips quiet hours and the cap, and nothing else", () => {
  const s = buildSeed();
  const ids = qualifierAudience(s);
  const rows = gate(s, { type: "emergency", studentIds: ids, at: NIGHT, emergency: true });
  assert.equal(rows.filter((r) => r.status === "held_quiet_hours" || r.status === "throttled").length, 0);
  assert.ok(rows.some((r) => r.status === "blocked_consent"), "consent withdrawn still blocks");
  assert.ok(rows.some((r) => r.status === "no_contact"), "no contact on file still blocks");
  assert.ok(rows.filter((r) => r.status === "send").length > 5);
  assert.match(rows.find((r) => r.status === "send")!.reason, /Emergency: sent now/);
});
test("rule 8: only the leader can send an emergency broadcast, with a reason and both languages", () => {
  const s = buildSeed();
  const input = { reason: "Road closure on the school route", textEn: "The school bus is delayed.", textAr: "تأخّرت حافلة المدرسة.", squadIds: "all" as const };
  assert.equal(sendEmergency(s, person(s, "p-omar"), input, NOW).ok, false);
  assert.equal(sendEmergency(s, person(s, "p-sara"), input, NOW).ok, false);
  const short = sendEmergency(s, person(s, "p-mariam"), { ...input, reason: "short" }, NOW);
  assert.equal(short.ok, false);
  const r = sendEmergency(s, person(s, "p-mariam"), input, NIGHT);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.ok(gateSummary(r.rows).send > 100);
    assert.equal(r.rows.some((x) => x.status === "held_quiet_hours"), false);
    assert.ok(s.activity.some((a) => a.action === "Sent an emergency broadcast" && /Road closure/.test(a.detail ?? "")));
  }
  assert.equal(emergencyAudience(s, ["sq-ai"]).length, 8);
});
test("rule 8: a teacher can only draft; release needs a preview and an approver's name", () => {
  const s = buildSeed();
  assert.equal(releaseMessage(s, person(s, "p-sara"), "m3", NOW).ok, false);
  const noPreview = releaseMessage(s, person(s, "p-omar"), "m3", NOW);
  assert.equal(noPreview.ok, false);
  assert.match((noPreview as { error: string }).error, /Preview/);
  previewMessage(s, person(s, "p-omar"), "m3", NOW);
  const before = s.data.deliveries.length;
  const r = releaseMessage(s, person(s, "p-omar"), "m3", NOW);
  assert.equal(r.ok, true);
  const m = s.data.messages.find((x) => x.id === "m3")!;
  assert.equal(m.status, "released");
  assert.equal(m.releasedBy, "p-omar", "the releaser's name is recorded");
  assert.ok(s.data.deliveries.length > before);
  assert.ok(s.outbox.length > 5, "what is sent lands in the outbox");
  assert.ok(s.activity.some((a) => a.action === "Released message" && a.actorId === "p-omar" && /under Omar Khalil's name/.test(a.detail ?? "")));
  const blocked = s.data.deliveries.filter((d) => d.messageId === "m3" && ["blocked_consent", "blocked_opt_out", "no_contact", "throttled"].includes(d.status));
  assert.ok(blocked.length >= 4 && blocked.every((d) => d.error && d.error.length > 10));
  assert.equal(releaseMessage(s, person(s, "p-omar"), "m3", NOW).ok, false, "cannot release twice");
});
test("delivery simulation: delivered, opened, or failed with a reason; WhatsApp falls back to email", () => {
  const s = buildSeed();
  previewMessage(s, person(s, "p-omar"), "m3", NOW);
  releaseMessage(s, person(s, "p-omar"), "m3", NOW);
  const r = simulateDelivery(s, "m3", NOW);
  assert.ok(r.delivered + r.read + r.failed > 5);
  const ds = s.data.deliveries.filter((d) => d.messageId === "m3");
  assert.equal(ds.some((d) => d.status === "sent"), false);
  assert.ok(ds.filter((d) => d.status === "failed").every((d) => d.error));
  assert.equal(s.data.messages.find((m) => m.id === "m3")!.status, "completed");
  assert.deepEqual(simulateDelivery(s, "m3", NOW), { delivered: 0, read: 0, failed: 0, fallback: 0 });
});
test("channels: WhatsApp, then email, then portal, from the guardian's preference", () => {
  const g = { channel: "whatsapp", whatsapp: undefined, email: "a@b", portal: false } as never;
  assert.deepEqual(channelFor(g), { used: "email", attempts: ["whatsapp", "email"] });
  assert.equal(channelFor({ channel: "whatsapp", whatsapp: "1", email: "a" } as never).used, "whatsapp");
  assert.deepEqual(channelFor({ channel: "email", email: "", portal: true } as never), { used: "in_app", attempts: ["email", "in_app"] });
  assert.equal(channelFor({ channel: "email", email: "", portal: false } as never).used, null);
  assert.equal(channelFor({ channel: "in_app", portal: false, email: "x" } as never).used, null, "the chain never goes backwards");
});

// ---- Rule 9: bad news about one student is a handoff
test("rule 9: negative types and negative wording about one student become personal handoffs", () => {
  const s = buildSeed();
  const sara = person(s, "p-sara");
  const a = createMessage(s, sara, { type: "attendance_concern", squadIds: ["sq-sci"], studentIds: ["st-hamda"], variables: {} }, NOW);
  assert.equal(a.status, "manual_handoff");
  const b = createMessage(s, sara, { type: "celebration", squadIds: [], studentIds: ["st-hamda"], variables: { celebration_note: "We are concerned that Hamda has missed three sessions and is behind.", celebration_note_ar: "x" } }, NOW);
  assert.equal(b.status, "manual_handoff");
  assert.match(b.reason!, /bad news about one student/);
  assert.equal(releaseMessage(s, person(s, "p-omar"), b.id, NOW).ok, false, "a handoff is never released by the platform");
  const sq = createMessage(s, sara, { type: "celebration", squadIds: ["sq-roboA"], studentIds: ["st-hamda", "st-001"], variables: { celebration_note: "Some sessions were missed", celebration_note_ar: "x" } }, NOW);
  assert.equal(sq.status, "draft", "tone is only judged for a message about one student");
  for (const w of ["concern", "missed", "behind", "not ready"]) assert.equal(hasNegativeTone(`Hamda is ${w} this week`), true, w);
  assert.equal(hasNegativeTone("Congratulations on second place"), false);
});

// ---- Rule 10: pseudonymisation after consent is withdrawn
test("rule 10: the alias is stable, short and the same everywhere", () => {
  assert.equal(aliasOf("st-saeed"), aliasOf("st-saeed"));
  assert.match(aliasOf("st-saeed"), /^Student [0-9A-F]{4}$/);
  assert.notEqual(aliasOf("st-saeed"), aliasOf("st-hamda"));
  const s = buildSeed();
  const saeed = s.data.students.find((x) => x.id === "st-saeed")!;
  assert.equal(shownName(s.data, "leader", saeed), "Saeed Al Falasi");
  setMediaConsent(s, person(s, "p-falasi"), "st-saeed", false, NOW);
  assert.equal(shownName(s.data, "leader", saeed), aliasOf("st-saeed"));
  assert.equal(shownName(s.data, "teacher", saeed), "Saeed Al Falasi", "teachers still need the name to coach");
  assert.equal(new Namer(s.data).name("st-saeed"), `${aliasOf("st-saeed")} (no media consent)`);
});
test("rule 10: from that moment every leader view and generated text uses the alias", () => {
  const s = buildSeed();
  const alias = aliasOf("st-saeed");
  const before = [studentRows(ctx(s, "p-mariam")).v, squadView(ctx(s, "p-mariam"), "sq-roboB").v, studentView(ctx(s, "p-mariam"), "st-saeed", "skills").v].join(" ");
  assert.ok(before.includes("Saeed Al Falasi"));
  setMediaConsent(s, person(s, "p-falasi"), "st-saeed", false, NOW);
  listFilters.q = ""; listFilters.year = "6"; listFilters.squad = ""; listFilters.flag = ""; listFilters.inProgramme = "";
  const c = ctx(s, "p-mariam");
  const views = { students: studentRows(c).v, squad: squadView(c, "sq-roboB").v, profile: studentView(c, "st-saeed", "skills").v, flags: flagsView(c).v };
  for (const [k, html] of Object.entries(views)) assert.equal(/Saeed|سعيد/.test(html), false, `${k} still shows the name`);
  assert.ok(views.students.includes(alias) && views.squad.includes(alias) && views.profile.includes(alias));
  listFilters.q = "Saeed";
  assert.equal(studentRows(c).v.includes(alias), false, "searching for the real name does not find the child");
  listFilters.q = "";
  assert.ok(studentRows(ctx(s, "p-omar")).v.includes("Saeed Al Falasi"), "the admin still sees the name");
  const text = `Note for ${"Saeed Al Falasi"}`;
  assert.deepEqual(findLeaks(s.data, new Namer(s.data).redact(text)), []);
  const csvNames = new Namer(s.data);
  assert.ok(csvNames.name("st-saeed").includes(alias));
});

// ---- Rule 12: portal closed below Year 9
test("rule 12: the student portal is closed below Year 9, with the reason and who to ask; the parent portal still works", () => {
  const s = buildSeed();
  assert.equal(portalOpen(s.data, s.data.students.find((x) => x.id === "st-leen")!), false);
  assert.equal(portalOpen(s.data, s.data.students.find((x) => x.id === "st-aarav")!), true);
  const leen = studentHome(ctx(s, "p-leen")).v;
  assert.match(leen, /opens in/);
  assert.match(leen, /Year 9/);
  assert.match(leen, /Who to ask/);
  assert.equal(/Competitions you are ready for/.test(leen), false, "nothing of the portal is shown");
  const carmen = parentHome(ctx(s, "p-garcia")).v;
  assert.match(carmen, /Leen/);
  assert.match(carmen, /opens in Year 9/);
  s.data.settings.studentPortalMinYear = 8;
  assert.equal(portalOpen(s.data, s.data.students.find((x) => x.id === "st-leen")!), true, "the minimum year is a setting");
});

// ---- Parent portal, consents and templates
test("parent portal: calm narrative with no percentages, and both children can be switched", () => {
  const s = buildSeed();
  portalForm().child = "st-hamda";
  const ar = parentHome(ctx(s, "p-falasi", "ar")).v;
  assert.match(ar, /متمكّن/);
  assert.equal(/\d+\s?%/.test(ar), false);
  const en = parentHome(ctx(s, "p-falasi", "en")).v;
  assert.match(en, /is secure in \d+ of \d+ skills for Gulf Robotics Challenge 2027/);
  assert.equal(/\d+\s?%/.test(en), false);
  portalForm().child = "st-saeed";
  assert.match(parentHome(ctx(s, "p-falasi", "en")).v, /Saeed is secure in/);
});
test("consents: travel consent records who, when and the form version, and the request closes", () => {
  const s = buildSeed();
  const req = s.data.consentRequests[0];
  decideTravel(s, person(s, "p-falasi"), req.id, true, NOW);
  assert.equal(s.data.consentRequests[0].status, "granted");
  const c = s.data.consents.find((x) => x.purpose === "travel" && x.editionId === req.editionId)!;
  assert.deepEqual([c.by, c.version, c.decidedOn, c.guardianId], ["Mariam Al Falasi", 1, NOW, "g-falasi"]);
  assert.match(studentView(ctx(s, "p-sara"), "st-hamda", "consent").v, /Given/, "the teacher side updates");
});
test("templates: an approved new version retires the old one and is used from then on", () => {
  const s = buildSeed();
  const d = s.data.templates.find((t) => t.status === "draft")!;
  const before = renderFor(s, s.data.messages.find((m) => m.id === "m3")!, qualifierAudience(s).slice(0, 1), s.data.students.find((x) => x.id === qualifierAudience(s)[0])!.guardianIds[0], "en");
  assert.equal(/arrive 10 minutes/.test(before.body), false);
  assert.equal(approveTemplate(s, person(s, "p-omar"), d.id, NOW), true);
  assert.equal(s.data.templates.filter((t) => t.key === d.key && t.status === "approved").length, 1);
  const after = renderFor(s, s.data.messages.find((m) => m.id === "m3")!, qualifierAudience(s).slice(0, 1), s.data.students.find((x) => x.id === qualifierAudience(s)[0])!.guardianIds[0], "en");
  assert.match(after.body, /arrive 10 minutes/);
});
test("audience: squad, year, event and single family", () => {
  const s = buildSeed();
  assert.equal(resolveAudience(s, { kind: "squad", squadIds: ["sq-roboA"] }).studentIds.length, 9);
  assert.equal(resolveAudience(s, { kind: "family", squadIds: [], studentId: "st-hamda" }).studentIds.length, 1);
  assert.ok(resolveAudience(s, { kind: "event", squadIds: [], editionId: "e-grc-cur" }).studentIds.length >= 18);
  assert.ok(resolveAudience(s, { kind: "year", squadIds: [], year: 9 }).studentIds.every((id) => s.data.students.find((x) => x.id === id)!.year === 9));
});
