/**
 * The messaging gate, delivery simulation and emergency broadcast. Port of backend/app/services/messaging/*
 * and channels.py. Rules: a teacher can only draft; an approver previews, then releases under their own name.
 * Order of checks per family: no contact, consent withdrawn, category opted out, weekly cap, quiet hours.
 * Emergency (leader only) skips quiet hours and the cap, and nothing else. Channel chain: WhatsApp, email, portal.
 */
import type { Delivery, DeliveryStatus, Guardian, Message, OutboxItem, Person, State } from "../types";
import { communicationsBlocked, latest } from "./consent";
import { addDays, fmtDate } from "./dates";
import { audience, pushActivity, renderFor } from "./writes";
import { can } from "./access";

export type Chan = "whatsapp" | "email" | "in_app";
export type GateStatus = "send" | "held_quiet_hours" | "throttled" | "blocked_opt_out" | "blocked_consent" | "no_contact";
export interface GateRow { guardianId: string; studentIds: string[]; status: GateStatus; reason: string; channel: Chan | null; attempts: Chan[]; recent: number; oneAway: boolean; lang: "en" | "ar" }
export const CHANNEL_LABEL: Record<string, string> = { whatsapp: "WhatsApp", email: "Email", in_app: "Parent portal", sms: "SMS", portal: "Parent portal", calendar: "Calendar" };
export const CATEGORY_LABEL: Record<string, string> = { logistics: "event arrangements", celebration: "celebration", result_notification: "results", progress_report: "progress notes", consent_request: "consent requests", selection_notice: "selection notices", emergency: "emergency" };
export const OPT_OUT_TYPES = ["logistics", "celebration", "result_notification", "progress_report", "consent_request", "selection_notice"];

const CHAIN: Chan[] = ["whatsapp", "email", "in_app"];
const available = (g: Guardian, c: Chan) => (c === "whatsapp" ? !!g.whatsapp : c === "email" ? !!g.email : !!g.portal);
/** WhatsApp, then email, then portal, starting at the guardian's preference. Returns the channel that would be used. */
export function channelFor(g: Guardian): { used: Chan | null; attempts: Chan[] } {
  const chain = CHAIN.slice(CHAIN.indexOf(g.channel));
  const attempts: Chan[] = [];
  for (const c of chain) { attempts.push(c); if (available(g, c)) return { used: c, attempts }; }
  return { used: null, attempts };
}
export function inQuietHours(time: string, start: string, end: string): boolean {
  return start > end ? time >= start || time < end : time >= start && time < end;
}
const SENT = new Set<DeliveryStatus>(["sent", "delivered", "read"]);
export function recentCount(s: State, guardianId: string, at: string): number {
  const since = addDays(at.slice(0, 10), -7);
  return s.data.deliveries.filter((d) => d.guardianId === guardianId && SENT.has(d.status) && d.sentAt && d.sentAt.slice(0, 10) > since && s.data.messages.find((m) => m.id === d.messageId)?.type !== "emergency").length;
}

export function gate(s: State, o: { type: string; studentIds: string[]; at: string; emergency?: boolean }): GateRow[] {
  const d = s.data, cap = d.settings.weeklyCap;
  return audience(s, o.studentIds).map((a) => {
    const g = d.guardians.find((x) => x.id === a.guardianId)!;
    const ch = channelFor(g);
    const recent = recentCount(s, g.id, o.at);
    const base = { guardianId: g.id, studentIds: a.studentIds, channel: ch.used, attempts: ch.attempts, recent, oneAway: recent === cap - 1, lang: g.lang };
    if (!ch.used) return { ...base, status: "no_contact", reason: "No contact on file: no WhatsApp number, email address or portal login." } as GateRow;
    const w = a.studentIds.map((sid) => latest(d, sid, "communications", undefined, g.id)).find((c) => c && communicationsBlocked(d, c.studentId, g.id));
    if (w) return { ...base, status: "blocked_consent", reason: `Consent withdrawn: this guardian withdrew programme-message consent${w.withdrawnOn ? ` on ${fmtDate(w.withdrawnOn.slice(0, 10))}` : ""}.` } as GateRow;
    if (!o.emergency && g.optOuts.includes(o.type)) return { ...base, status: "blocked_opt_out", reason: `Opted out: this family has stopped ${CATEGORY_LABEL[o.type] ?? o.type} messages.` } as GateRow;
    if (!o.emergency && recent >= cap) return { ...base, status: "throttled", reason: `Weekly cap reached: already sent ${recent} messages in the last 7 days (the cap is ${cap}).` } as GateRow;
    const q = g.quiet ?? { start: d.settings.quietStart, end: d.settings.quietEnd };
    if (!o.emergency && inQuietHours(o.at.slice(11, 16), q.start, q.end)) return { ...base, status: "held_quiet_hours", reason: `Quiet hours: held until ${q.end}.` } as GateRow;
    return { ...base, status: "send", reason: o.emergency ? "Emergency: sent now, skipping quiet hours and the weekly cap." : ch.attempts.length > 1 ? `Will send by ${CHANNEL_LABEL[ch.used]} (${CHANNEL_LABEL[ch.attempts[0]]} is not available for this family).` : `Will send by ${CHANNEL_LABEL[ch.used]}.` } as GateRow;
  });
}
export const gateSummary = (rows: GateRow[]) => ({ total: rows.length, send: rows.filter((r) => r.status === "send").length, held: rows.filter((r) => r.status === "held_quiet_hours").length, throttled: rows.filter((r) => r.status === "throttled").length, optOut: rows.filter((r) => r.status === "blocked_opt_out").length, consent: rows.filter((r) => r.status === "blocked_consent").length, noContact: rows.filter((r) => r.status === "no_contact").length, oneAway: rows.filter((r) => r.oneAway && r.status === "send").length });

const STATUS_OF: Record<GateStatus, DeliveryStatus> = { send: "sent", held_quiet_hours: "held_quiet_hours", throttled: "throttled", blocked_opt_out: "blocked_opt_out", blocked_consent: "blocked_consent", no_contact: "no_contact" };
const outboxChannel = (c: Chan): OutboxItem["channel"] => (c === "in_app" ? "portal" : c);

function writeDeliveries(s: State, m: Message, rows: GateRow[], at: string) {
  for (const r of rows) {
    const g = s.data.guardians.find((x) => x.id === r.guardianId)!;
    const rend = renderFor(s, m, r.studentIds, r.guardianId);
    const other = renderFor(s, m, r.studentIds, r.guardianId, g.lang === "ar" ? "en" : "ar");
    const sent = r.status === "send";
    const del: Delivery = { id: `dl${++s.seq}`, messageId: m.id, guardianId: g.id, studentIds: r.studentIds, lang: g.lang, planned: g.channel, used: sent ? r.channel! : undefined, attempts: sent ? r.attempts : [], status: STATUS_OF[r.status], sentAt: sent ? at : undefined, error: sent ? undefined : r.reason, subject: rend.subject, body: rend.body, subjectAlt: other.subject, bodyAlt: other.body };
    s.data.deliveries.push(del);
    if ((sent || r.status === "held_quiet_hours") && r.channel) {
      s.outbox.unshift({ id: `ob${++s.seq}`, at, channel: outboxChannel(r.channel), to: r.channel === "email" ? g.email : r.channel === "whatsapp" ? g.whatsapp! : g.name, lang: g.lang, status: sent ? "Sent" : `Held until ${(g.quiet ?? { end: s.data.settings.quietEnd }).end}`, subject: rend.subject, body: rend.body, read: false });
    }
  }
}

/** An approver releases a previewed draft under their own name. Teachers cannot. */
export function releaseMessage(s: State, actor: Person, messageId: string, at: string): { ok: true; rows: GateRow[] } | { ok: false; error: string } {
  const m = s.data.messages.find((x) => x.id === messageId);
  if (!m) return { ok: false, error: "That message does not exist." };
  if (!can(actor, "release_messages")) return { ok: false, error: "Only a programme admin or school leader can release a message. Teachers can draft." };
  if (m.status !== "draft") return { ok: false, error: "This message is not a draft." };
  if (!m.previewedAt) return { ok: false, error: "Preview the message with the real families before releasing it." };
  const rows = gate(s, { type: m.type, studentIds: m.studentIds, at });
  writeDeliveries(s, m, rows, at);
  m.status = "released"; m.releasedBy = actor.id; m.releasedOn = at;
  const sum = gateSummary(rows);
  pushActivity(s, at, actor, "Released message", m.title, `${sum.send} sent, ${sum.held} held, ${rows.length - sum.send - sum.held} not sent. Released under ${actor.name}'s name.`);
  return { ok: true, rows };
}

const hash = (t: string) => { let h = 2166136261; for (const c of t) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h / 4294967296; };
/** Moves "sent" deliveries on: delivered, read, or failed with a reason. WhatsApp failures fall back to email. */
export function simulateDelivery(s: State, messageId: string, at: string): { delivered: number; read: number; failed: number; fallback: number } {
  const out = { delivered: 0, read: 0, failed: 0, fallback: 0 };
  for (const d of s.data.deliveries.filter((x) => x.messageId === messageId && x.status === "sent")) {
    const r = hash(d.id);
    const g = s.data.guardians.find((x) => x.id === d.guardianId)!;
    if (r < 0.14) {
      if (d.used === "whatsapp" && g.email && r < 0.07) { d.attempts = ["whatsapp", "email"]; d.used = "email"; d.status = "delivered"; d.deliveredAt = at; d.error = "WhatsApp number not registered. Sent by email instead."; out.fallback++; out.delivered++; }
      else { d.status = "failed"; d.error = d.used === "email" ? (r < 0.105 ? "Email bounced: mailbox full." : "Email address not found.") : d.used === "whatsapp" ? "WhatsApp number not registered." : "Portal message could not be shown: no login."; out.failed++; }
    } else if (r < 0.58) { d.status = "delivered"; d.deliveredAt = at; out.delivered++; }
    else { d.status = "read"; d.deliveredAt = at; d.openedAt = at; out.read++; }
  }
  const m = s.data.messages.find((x) => x.id === messageId);
  if (m && m.status === "released" && !s.data.deliveries.some((x) => x.messageId === messageId && x.status === "sent")) m.status = "completed";
  return out;
}

// ---------------------------------------------------------------- emergency (leader only)
export interface EmergencyInput { reason: string; textEn: string; textAr: string; squadIds: string[] | "all" }
export function emergencyAudience(s: State, squadIds: string[] | "all"): string[] {
  if (squadIds === "all") return s.data.students.filter((x) => x.status === "active").map((x) => x.id);
  return [...new Set(s.data.memberships.filter((m) => m.status === "active" && squadIds.includes(m.squadId)).map((m) => m.studentId))];
}
export function sendEmergency(s: State, actor: Person, i: EmergencyInput, at: string): { ok: true; message: Message; rows: GateRow[] } | { ok: false; error: string } {
  if (!can(actor, "emergency_broadcast")) return { ok: false, error: "Only the school leader can send an emergency broadcast." };
  if (i.reason.trim().length < 10) return { ok: false, error: "Give a reason of at least 10 characters. It is kept in the Activity log." };
  if (!i.textEn.trim() || !i.textAr.trim()) return { ok: false, error: "Write the message in English and in Arabic." };
  const ids = emergencyAudience(s, i.squadIds);
  const m: Message = { id: `m${++s.seq}`, type: "emergency", title: `Emergency: ${i.textEn.trim().slice(0, 48)}`, status: "released", createdBy: actor.id, createdOn: at, squadIds: i.squadIds === "all" ? [] : i.squadIds, studentIds: ids, variables: { notice_en: i.textEn.trim(), notice_ar: i.textAr.trim() }, releasedBy: actor.id, releasedOn: at, emergency: true, reason: i.reason.trim(), audience: i.squadIds === "all" ? "Whole school" : "Chosen squads", previewedAt: at };
  s.data.messages.push(m);
  const rows = gate(s, { type: "emergency", studentIds: ids, at, emergency: true });
  writeDeliveries(s, m, rows, at);
  const sum = gateSummary(rows);
  pushActivity(s, at, actor, "Sent an emergency broadcast", m.title, `Reason: ${i.reason.trim()}. ${sum.send} of ${rows.length} families reached; ${rows.length - sum.send} blocked.`);
  return { ok: true, message: m, rows };
}
