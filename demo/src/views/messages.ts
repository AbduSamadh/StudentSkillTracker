import type { Delivery, Message, Student } from "../types";
import { h, raw, esc, Safe, join } from "../ui/h";
import { btn, empty, eyebrow, hl, notice, table, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { form } from "../ui/forms";
import { mySquads, squadMembers, can, scopedStudents, currentSeasonId } from "../logic/access";
import { MESSAGE_TYPES, NEGATIVE_TYPES, audience, hasNegativeTone, renderFor, resolveAudience, type AudienceSpec } from "../logic/writes";
import { CHANNEL_LABEL, gate, gateSummary, type GateRow } from "../logic/messaging";
import { Namer } from "../logic/consent";
import { fmtDateTime } from "../logic/dates";
import { nowIso } from "../store";
import type { Ctx } from "./ctx";
import { plural, shown } from "./ctx";

export const mf = () => form("msg", { open: false, kind: "logistics", audKind: "squad", squadIds: [] as string[], year: 9, editionId: "e-grc-cur", studentId: "", meet: "06:45", pickup: "17:30", kit: "Lunch, water, school PE kit", note: "", noteAr: "", extra: "", saved: "" as string });
export const rel = () => form("release", { when: "now", filter: "all", confirmed: false });
export const dl = () => form("dlog", { msg: "", status: "", q: "" });

export const vars = (f: Record<string, any>): Record<string, string> => ({ meet_time: f.meet, pickup_time: f.pickup, kit_list: f.kit, celebration_note: f.note, celebration_note_ar: f.noteAr || f.note, result_summary: f.note, consent_label: "travel", consent_label_ar: "السفر", ...(f.extra ? { note_extra: f.extra } : {}) });
export const kindOf = (id: string) => MESSAGE_TYPES.find((x) => x.id === id) ?? MESSAGE_TYPES[0];
export const specOf = (f: Record<string, any>): AudienceSpec => ({ kind: f.audKind, squadIds: f.squadIds, year: Number(f.year), editionId: f.editionId, studentId: f.studentId });

export const STATUS_LABEL: Record<string, string> = { pending: "Waiting", held_quiet_hours: "Held for quiet hours", throttled: "Held: weekly cap reached", blocked_consent: "Blocked: consent withdrawn", blocked_opt_out: "Blocked: opted out", no_contact: "Blocked: no contact on file", sent: "Sent", delivered: "Delivered", read: "Opened", failed: "Failed", cancelled: "Cancelled" };
export const statusTag = (st: string): Safe => tag(STATUS_LABEL[st] ?? st, st === "read" || st === "delivered" || st === "sent" ? "ok" : st === "held_quiet_hours" || st === "throttled" || st === "pending" ? "warn" : "bad", st === "read" ? "eye" : st === "delivered" || st === "sent" ? "check" : st.startsWith("held") || st === "throttled" || st === "pending" ? "hourglass" : "ban");
const gateTag = (s: GateRow["status"]) => statusTag(s === "send" ? "sent" : s);

export function messagesView(c: Ctx): Safe {
  const d = c.data, f = mf();
  const mine = c.me.role === "teacher";
  const msgs = d.messages.filter((m) => !m.emergency && (!mine || m.createdBy === c.me.id || m.status === "completed"));
  const drafts = msgs.filter((m) => m.status === "draft"), hand = msgs.filter((m) => m.status === "manual_handoff"), sent = msgs.filter((m) => m.status === "completed" || m.status === "released");
  const saved = f.saved ? d.messages.find((m) => m.id === f.saved) : undefined;
  const approver = can(c.me, "release_messages");
  const row = (m: Message) => h`<li style="flex-wrap:wrap"><div class="li-main" style="min-width:min(100%,240px)"><strong><a href="#message-${m.id}">${m.title}</a></strong><span class="li-sub">By ${d.people.find((p) => p.id === m.createdBy)?.name} · ${fmtDateTime(m.createdOn)} · ${plural(audience(c.state, m.studentIds).length, "family", "families")}</span>${m.reason ? h`<span class="li-sub">${m.reason}</span>` : ""}</div>
    ${m.status === "draft" ? tag("Waiting for an approver", "warn", "hourglass") : m.status === "manual_handoff" ? tag("For personal sending", "accent", "send") : m.status === "released" ? tag("Released", "accent", "send") : tag("Sent", "ok", "check")}
    ${m.status === "manual_handoff" ? btn("Mark as sent", { act: "msg-sent", data: { id: m.id }, sm: true, ic: "check" }) : ""}
    ${m.status === "draft" && approver ? btn("Preview and release", { href: `#message-${m.id}`, sm: true, kind: "primary", ic: "arrowRight" }) : btn("Open", { href: `#message-${m.id}`, sm: true })}</li>`;
  return h`<header class="page-head">${eyebrow("Parents")}<h1>Parent ${hl("messages")}</h1><p>Write to families. ${mine ? "An approver checks it before it is sent." : "Drafts wait here for you to preview and release."} Attendance concerns and bad news about one student are never sent by the platform: you send them personally.</p></header>
    <div class="row">${btn(f.open ? "Close the form" : "Write a message", { act: "msg-toggle", ic: "message", kind: "primary", id: "msg-toggle" })}${can(c.me, "view_school_analytics") ? btn("Delivery log", { href: "#delivery-log", ic: "list" }) : ""}</div>
    ${saved ? h`<div class="mt">${notice(saved.status === "draft" ? "ok" : "info", saved.status === "draft" ? "Saved as a draft. It waits for an approver." : "Prepared for personal sending", saved.status === "draft" ? h`<p>An admin or leader previews it with the real families and releases it under their own name. You cannot send it yourself.</p>` : h`<p>${saved.reason} Speak to the family yourself, then mark it as sent here.</p>`)}</div>` : ""}
    ${f.open ? composer(c) : ""}
    ${hand.length ? h`<section class="mt-l"><h2 style="font-size:18px">For personal sending <span class="tag">${hand.length}</span></h2><ul class="list mt-s">${hand.map(row)}</ul></section>` : ""}
    <section class="mt-l"><h2 style="font-size:18px">Waiting for an approver <span class="tag">${drafts.length}</span></h2>${drafts.length ? h`<ul class="list mt-s">${drafts.map(row)}</ul>` : h`<div class="mt-s">${empty("No drafts waiting", "Write a message above. It waits here for an approver.")}</div>`}</section>
    ${sent.length ? h`<section class="mt-l"><h2 style="font-size:18px">Released and sent <span class="tag">${sent.length}</span></h2><ul class="list mt-s">${sent.map(row)}</ul></section>` : ""}`;
}

function composer(c: Ctx): Safe {
  const d = c.data, f = mf();
  const kind = kindOf(f.kind);
  const neg = NEGATIVE_TYPES.has(kind.type);
  const squads = (c.me.role === "teacher" ? mySquads(d, c.me) : d.squads.filter((s) => s.seasonId === currentSeasonId(d)));
  const allowed = c.me.role === "teacher" ? new Set(scopedStudents(d, c.me).map((s) => s.id)) : undefined;
  const spec = specOf(f);
  const aud = resolveAudience(c.state, neg && spec.kind !== "family" ? { ...spec, kind: "squad" } : spec, allowed);
  const eds = d.editions.filter((e) => e.endsOn >= "2026-11-01").sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  const needsEd = !!kind.needsEdition;
  const famOpts = (allowed ? scopedStudents(d, c.me) : d.students.filter((s) => s.status === "active")).sort((a, b) => (a.family + a.given < b.family + b.given ? -1 : 1)).slice(0, 200);
  const free = Object.values(vars(f)).join(" ");
  const tone = aud.studentIds.length === 1 && hasNegativeTone(free);
  const draftMsg = { type: kind.type, editionId: needsEd ? f.editionId : undefined, squadIds: spec.kind === "squad" ? f.squadIds : [], variables: vars(f) };
  let preview: Safe | string = "";
  if (aud.studentIds.length) {
    const a = audience(c.state, aud.studentIds)[0];
    const en = renderFor(c.state, draftMsg, a.studentIds, a.guardianId, "en"), ar = renderFor(c.state, draftMsg, a.studentIds, a.guardianId, "ar");
    preview = h`<div class="cols even"><div class="mail"><p class="eyebrow">English</p><strong>${en.subject}</strong><pre>${en.body}</pre></div><div class="mail" dir="rtl" lang="ar"><p class="eyebrow">العربية</p><strong>${ar.subject}</strong><pre>${ar.body}</pre></div></div>
      <p class="small muted mt-s">${plural(audience(c.state, aud.studentIds).length, "family", "families")} (${plural(aud.studentIds.length, "student")}). Each family reads it in its own language. Shown with ${a.guardianId ? d.guardians.find((g) => g.id === a.guardianId)?.name : ""}'s details.</p>`;
  }
  const opt = (id: string, label: string, on: boolean) => raw(`<option value="${id}"${on ? " selected" : ""}>${esc(label)}</option>`);
  return h`<section class="panel mt steps"><section><h2><span class="step-n">1</span>Which template?</h2><div class="field"><label for="mg-t" class="sr-only">Template</label><select id="mg-t" data-input="form" data-form="msg" data-key="kind" data-rerender="1">${MESSAGE_TYPES.map((t) => opt(t.id, t.label, f.kind === t.id))}</select><span class="hint">${kind.help}</span></div>${neg ? h`<div class="mt-s">${notice("info", "This will not be sent by the platform", "It becomes a message prepared for you to send personally.")}</div>` : ""}</section>
    <section><h2><span class="step-n">2</span>Who is it for?</h2><div class="chips" role="group" aria-label="Audience">${(neg ? [["family", "One family"]] : [["squad", "A squad"], ["year", "A year group"], ["event", "An event"], ["family", "One family"]]).map(([k, l]) => raw(`<button type="button" class="chip plain" data-act="msg-aud" data-kind="${k}" aria-pressed="${(neg ? "family" : f.audKind) === k}">${l}</button>`))}</div>
      ${(neg ? "family" : f.audKind) === "squad" ? h`<div class="chips mt-s" role="group" aria-label="Squad">${squads.map((s) => raw(`<button type="button" class="chip plain" data-act="msg-squad" data-id="${s.id}" aria-pressed="${f.squadIds.includes(s.id)}">${esc(s.name)}</button>`))}</div>` : ""}
      ${f.audKind === "year" && !neg ? h`<div class="field mt-s"><label for="mg-y">Year group</label><select id="mg-y" data-input="form" data-form="msg" data-key="year" data-num="1" data-rerender="1">${[6, 7, 8, 9, 10, 11, 12, 13].map((y) => opt(String(y), `Year ${y}`, Number(f.year) === y))}</select></div>` : ""}
      ${f.audKind === "event" && !neg ? h`<div class="field mt-s"><label for="mg-ev">Event</label><select id="mg-ev" data-input="form" data-form="msg" data-key="editionId" data-rerender="1">${eds.map((e) => opt(e.id, e.name, f.editionId === e.id))}</select></div>` : ""}
      ${(neg ? "family" : f.audKind) === "family" ? h`<div class="field mt-s"><label for="mg-s">The family of</label><select id="mg-s" data-input="form" data-form="msg" data-key="studentId" data-rerender="1"><option value="">Choose a student</option>${famOpts.map((s) => opt(s.id, `${s.given} ${s.family} (Year ${s.year})`, f.studentId === s.id))}</select></div>` : ""}</section>
    ${needsEd && f.audKind !== "event" ? h`<section><h2><span class="step-n">3</span>Which competition?</h2><div class="field"><label for="mg-e" class="sr-only">Competition</label><select id="mg-e" data-input="form" data-form="msg" data-key="editionId" data-rerender="1">${eds.map((e) => opt(e.id, e.name, f.editionId === e.id))}</select></div></section>` : ""}
    <section><h2><span class="step-n">${needsEd && f.audKind !== "event" ? 4 : 3}</span>The details</h2>${kind.type === "logistics" ? h`<div class="gridform"><div class="field"><label for="mg-m">Meeting time</label><input id="mg-m" type="time" data-input="form" data-form="msg" data-key="meet" data-rerender="1" value="${f.meet}"></div><div class="field"><label for="mg-p">Pick-up time</label><input id="mg-p" type="time" data-input="form" data-form="msg" data-key="pickup" data-rerender="1" value="${f.pickup}"></div><div class="field" style="grid-column:1/-1"><label for="mg-k">What to bring</label><input id="mg-k" type="text" data-input="form" data-form="msg" data-key="kit" data-rerender="1" value="${f.kit}"></div></div>` : kind.type === "celebration" ? h`<div class="field"><label for="mg-n">What you are celebrating (English)</label><textarea id="mg-n" data-input="form" data-form="msg" data-key="note" data-rerender="1">${f.note}</textarea></div><div class="field"><label for="mg-na">What you are celebrating (Arabic)</label><textarea id="mg-na" dir="rtl" data-input="form" data-form="msg" data-key="noteAr" data-rerender="1">${f.noteAr}</textarea></div>` : kind.type === "result_notification" ? h`<div class="field"><label for="mg-n">How the team did</label><input id="mg-n" type="text" data-input="form" data-form="msg" data-key="note" data-rerender="1" value="${f.note}" placeholder="e.g. placed 2nd of 6 teams"></div>` : kind.type === "progress_report" ? h`<p class="muted">The wording comes from the approved template. It includes only progress notes a teacher has approved: ${plural(d.notes.filter((n) => n.status === "approved").length, "approved note")} so far.</p>` : h`<p class="muted">The wording comes from the approved template.</p>`}
      <div class="field mt-s"><label for="mg-x">Add a personal line <span class="tag outline">optional</span></label><textarea id="mg-x" data-input="form" data-form="msg" data-key="extra" data-rerender="1" placeholder="e.g. Please come to the front gate">${f.extra}</textarea></div>
      ${tone ? h`<div class="mt-s">${notice("warn", "This reads as bad news about one student", "So the platform will not send it. It will be prepared for you to send personally.")}</div>` : ""}</section>
    <section><h2><span class="step-n">${needsEd && f.audKind !== "event" ? 5 : 4}</span>Save and check</h2><p class="small muted">${aud.label || "Choose who it is for."}</p>${preview || h`<p class="muted">Choose who it is for to see the message in English and Arabic.</p>`}<p class="small" role="alert" id="mg-msg"></p></section>
    <div class="row">${btn(neg || tone ? "Prepare for personal sending" : "Save as a draft", { act: "msg-save", kind: "primary", ic: "check", id: "msg-save" })}</div></section>`;
}

// ------------------------------------------------------------------------------------------ one message: preview, release gate, delivery
export const releaseAt = (c: Ctx, when: string) => (when === "night" ? `${c.today}T21:15` : nowIso());

export function messageView(c: Ctx, id: string): Safe {
  const d = c.data, f = rel();
  const m = d.messages.find((x) => x.id === id);
  if (!m) return empty("Message not found", "", btn("Back to messages", { href: "#messages", ic: "arrowLeft" }));
  const approver = can(c.me, "release_messages");
  const names = new Namer(d);
  const head = h`<header class="page-head"><a href="#messages" class="small">${icon("arrowLeft", 14)} All messages</a><p class="eyebrow mt-s">${m.emergency ? "Emergency broadcast" : "Parent message"} · by ${d.people.find((p) => p.id === m.createdBy)?.name}</p><h1>${m.title}</h1><p>${m.audience ?? ""} ${plural(audience(c.state, m.studentIds).length, "family", "families")}. ${m.status === "draft" ? tag("Draft: waiting for an approver", "warn", "hourglass") : m.status === "manual_handoff" ? tag("For personal sending", "accent", "send") : tag(m.status === "completed" ? "Sent" : "Released", "ok", "check")}</p></header>`;
  if (m.status === "manual_handoff") {
    const dd = d.deliveries.find((x) => x.messageId === m.id);
    return h`${head}${notice("info", "The platform will not send this", m.reason ?? "")}${dd ? h`<section class="panel mt"><p class="eyebrow">What to say (to ${d.guardians.find((g) => g.id === dd.guardianId)?.name})</p><div class="mail"><strong>${dd.subject}</strong><pre>${dd.body}</pre></div><div class="row mt">${btn("Mark as sent", { act: "msg-sent", data: { id: m.id }, kind: "primary", ic: "check" })}</div></section>` : ""}`;
  }
  const first = audience(c.state, m.studentIds)[0];
  const en = first ? renderFor(c.state, m, first.studentIds, first.guardianId, "en") : null, ar = first ? renderFor(c.state, m, first.studentIds, first.guardianId, "ar") : null;
  const previewBlock = en && ar ? h`<div class="cols even"><div class="mail"><p class="eyebrow">English</p><strong>${en.subject}</strong><pre>${en.body}</pre></div><div class="mail" dir="rtl" lang="ar"><p class="eyebrow">العربية</p><strong>${ar.subject}</strong><pre>${ar.body}</pre></div></div>` : "";
  if (m.status === "draft") {
    const at = releaseAt(c, f.when);
    const rows = gate(c.state, { type: m.type, studentIds: m.studentIds, at });
    const sm = gateSummary(rows);
    const shownRows = rows.filter((r) => f.filter === "all" || (f.filter === "send" ? r.status === "send" : f.filter === "held" ? r.status === "held_quiet_hours" || r.status === "throttled" : r.status.startsWith("blocked") || r.status === "no_contact"));
    const stu = (ids: string[]) => ids.map((i) => d.students.find((x) => x.id === i)!.given).join(", ");
    return h`${head}
      <section class="panel"><div class="panel-head"><h2>1. Preview in English and Arabic</h2></div>${previewBlock}</section>
      <section class="panel mt"><div class="panel-head"><h2>2. Who gets it, and who does not</h2>${tag("Checked against the real families", "outline", "shield")}</div>
        <div class="kpis four mt-s">${kpiMini("Families", sm.total, "")}${kpiMini("Will be sent", sm.send, sm.oneAway ? `${sm.oneAway} one away from the weekly cap` : "")}${kpiMini("Held", sm.held + sm.throttled, `${sm.held} quiet hours, ${sm.throttled} weekly cap`)}${kpiMini("Not sent", sm.optOut + sm.consent + sm.noContact, `${sm.optOut} opted out, ${sm.consent} consent withdrawn, ${sm.noContact} no contact`)}</div>
        <div class="row mt"><div class="field"><label for="rel-when">If released</label><select id="rel-when" data-input="form" data-form="release" data-key="when" data-rerender="1"><option value="now"${f.when === "now" ? " selected" : ""}>Now (08:30)</option><option value="night"${f.when === "night" ? " selected" : ""}>Tonight at 21:15 (quiet hours)</option></select></div>
          <div class="chips" role="group" aria-label="Show">${[["all", "Everyone"], ["send", "Will be sent"], ["held", "Held"], ["blocked", "Not sent"]].map(([k, l]) => raw(`<button type="button" class="chip plain" data-act="rel-filter" data-f="${k}" aria-pressed="${f.filter === k}">${l}</button>`))}</div></div>
        <div class="mt-s" id="gate-rows">${table({ caption: "Per family", head: [{ label: "Family" }, { label: "Students" }, { label: "Result" }, { label: "Why" }], rows: shownRows.map((r) => [h`<span class="fam-cell"><strong>${d.guardians.find((g) => g.id === r.guardianId)!.name}</strong><span class="small muted" style="display:block">${r.lang === "ar" ? "Arabic" : "English"} · ${r.channel ? CHANNEL_LABEL[r.channel] : "no channel"}</span></span>`, stu(r.studentIds), gateTag(r.status), r.reason + (r.oneAway && r.status === "send" ? " This will be their third message this week: one away from the cap." : "")]), rowClass: (i) => (shownRows[i].status === "send" ? "" : "gap-row") })}</div></section>
      <section class="panel mt"><div class="panel-head"><h2>3. Release</h2></div>
        ${approver ? h`${m.previewedAt ? notice("ok", "Previewed", `Previewed ${fmtDateTime(m.previewedAt)}.`) : notice("info", "Preview first", "Read both versions and the list above, then confirm you have previewed it.")}
          <div class="row mt">${!m.previewedAt ? btn("I have previewed it with the real families", { act: "msg-preview", data: { id: m.id }, ic: "eye", id: "msg-preview" }) : ""}${btn("Release under my name", { act: "msg-release-ask", data: { id: m.id }, kind: "primary", ic: "send", id: "msg-release", disabled: !m.previewedAt })}</div><p class="small muted mt-s">Your name, ${c.me.name}, is recorded as the person who released it.</p>`
        : notice("info", "Waiting for an approver", "Only a programme admin or school leader can release a message. You wrote it; they check it and release it under their own name.")}</section>`;
  }
  // released: delivery log
  const dels = d.deliveries.filter((x) => x.messageId === m.id);
  const pending = dels.filter((x) => x.status === "sent").length;
  return h`${head}
    <section class="panel"><div class="panel-head"><h2>Released ${m.releasedOn ? fmtDateTime(m.releasedOn) : ""} by ${d.people.find((p) => p.id === m.releasedBy)?.name}</h2><span class="row">${pending ? btn("Simulate delivery", { act: "msg-simulate", data: { id: m.id }, ic: "play", id: "msg-simulate" }) : ""}${btn("Export delivery log (CSV)", { act: "dl-export", data: { id: m.id }, ic: "download", id: "dl-export" })}</span></div>
      <p class="small muted">${pending ? "Messages are marked sent. Simulate delivery moves them on to delivered, opened or failed, with WhatsApp falling back to email." : "Every family and what happened to it."}</p>
      <div class="mt-s">${deliveryTable(c, dels)}</div></section>
    <section class="panel mt"><div class="panel-head"><h2>What families read</h2></div>${previewBlock}</section>`;
}
const kpiMini = (l: string, n: number, sub: string) => h`<div class="kpi compact"><div class="l">${l}</div><div class="v">${n}</div>${sub ? h`<div class="base">${sub}</div>` : ""}</div>`;

const NEXT: Record<string, string> = { failed: "Try another channel or call the family.", no_contact: "Add a contact in Users and roles.", blocked_consent: "The family can switch programme messages back on in the parent portal.", blocked_opt_out: "They can switch this type back on under Contact preferences.", throttled: "It goes out when the family is under the weekly cap again." };
/** What happened to a delivery, until when it waits, and what to do next. Always matches the status. */
export function deliveryDetail(c: Ctx, x: Delivery): string {
  const d = c.data; const m = d.messages.find((y) => y.id === x.messageId);
  const g = d.guardians.find((y) => y.id === x.guardianId);
  switch (x.status) {
    case "pending": return m?.status === "manual_handoff" ? `Waiting for ${d.people.find((p) => p.id === m.createdBy)?.name ?? "the teacher"} to send it personally.` : "Waiting to be released.";
    case "held_quiet_hours": return `Held for quiet hours, sends at ${(g?.quiet ?? { end: d.settings.quietEnd }).end}.`;
    case "sent": return `Released ${x.sentAt ? x.sentAt.slice(11, 16) : ""}, waiting for delivery.`;
    case "delivered": return `${x.error ? x.error + " " : ""}Delivered ${x.deliveredAt ? fmtDateTime(x.deliveredAt) : ""}${x.used ? " by " + CHANNEL_LABEL[x.used] : ""}.`;
    case "read": return `Opened ${fmtDateTime(x.openedAt ?? x.deliveredAt ?? x.sentAt ?? "")}.`;
    case "cancelled": return "Cancelled before it was sent.";
    default: return `${x.error ?? STATUS_LABEL[x.status]} ${NEXT[x.status] ?? ""}`.trim();
  }
}
export function deliveryTable(c: Ctx, dels: Delivery[], withMessage = false): Safe {
  const d = c.data;
  if (!dels.length) return empty("No deliveries match", "Try another message, status or word.");
  return table({ caption: "Deliveries", head: [...(withMessage ? [{ label: "Message" }] : []), { label: "Family" }, { label: "Students" }, { label: "Channel" }, { label: "Status" }, { label: "Detail" }],
    rows: dels.map((x) => { const g = d.guardians.find((y) => y.id === x.guardianId)!; const m = d.messages.find((y) => y.id === x.messageId);
      const cells: (Safe | string)[] = [h`<strong>${g.name}</strong><span class="small muted" style="display:block">${x.lang === "ar" ? "Arabic" : "English"}</span>`, x.studentIds.map((i) => shown(c, d.students.find((s) => s.id === i)!, true)).join(", "), x.attempts.length > 1 ? `${x.attempts.map((a) => CHANNEL_LABEL[a]).join(" → ")}` : x.used ? CHANNEL_LABEL[x.used] : CHANNEL_LABEL[x.planned], statusTag(x.status), deliveryDetail(c, x)];
      return withMessage ? [h`<a href="#message-${x.messageId}"><strong>${m?.title ?? ""}</strong></a><span class="small muted" style="display:block">${m?.releasedOn ? `Released ${fmtDateTime(m.releasedOn)}` : m ? `Written ${fmtDateTime(m.createdOn)}` : ""}</span>`, ...cells] : cells; }),
    rowClass: (i) => (["failed", "blocked_consent", "blocked_opt_out", "no_contact", "throttled", "held_quiet_hours"].includes(dels[i].status) ? "gap-row" : "") });
}

export function filteredDeliveries(c: Ctx): Delivery[] {
  const f = dl(); const q = f.q.trim().toLowerCase();
  const d = c.data;
  const when = (x: Delivery) => { const m = d.messages.find((y) => y.id === x.messageId); return m?.releasedOn ?? m?.createdOn ?? ""; };
  return d.deliveries.filter((x) => (!f.msg || x.messageId === f.msg) && (!f.status || x.status === f.status) && (!q || `${d.guardians.find((g) => g.id === x.guardianId)?.name} ${x.subject}`.toLowerCase().includes(q)))
    .sort((a, b) => (when(b) < when(a) ? -1 : when(b) > when(a) ? 1 : (d.guardians.find((g) => g.id === a.guardianId)!.name < d.guardians.find((g) => g.id === b.guardianId)!.name ? -1 : 1)));
}
export function filterLabel(c: Ctx): string {
  const f = dl(); const parts: string[] = [];
  if (f.msg) parts.push(c.data.messages.find((m) => m.id === f.msg)?.title ?? "one message");
  if (f.status) parts.push(`${STATUS_LABEL[f.status] ?? f.status} only`);
  if (f.q.trim()) parts.push(`matching “${f.q.trim()}”`);
  return parts.join(" · ");
}
export function deliveryLogRows(c: Ctx): Safe {
  const list = filteredDeliveries(c);
  return h`<p class="small muted" role="status" aria-live="polite">Showing ${Math.min(list.length, 80)} of ${list.length} deliveries.</p>${deliveryTable(c, list.slice(0, 80), true)}`;
}
export function deliveryLogView(c: Ctx): Safe {
  const d = c.data, f = dl();
  const withD = d.messages.filter((m) => d.deliveries.some((x) => x.messageId === m.id));
  return h`<header class="page-head">${eyebrow("Parents")}<h1>Delivery ${hl("log")}</h1><p>Every family, the channel planned and used, what happened and why. Export it as CSV, which opens in Excel with Arabic names intact. Students without media consent appear under an alias.</p></header>
    <section class="panel"><form class="filters" onsubmit="return false"><div class="field wide"><label for="dl-q">Search family or subject</label><input id="dl-q" type="search" data-input="dlog" data-key="q" value="${f.q}" autocomplete="off"></div>
      <div class="field"><label for="dl-m">Message</label><select id="dl-m" data-input="dlog" data-key="msg"><option value="">All messages</option>${withD.map((m) => raw(`<option value="${m.id}"${f.msg === m.id ? " selected" : ""}>${esc(m.title)}</option>`))}</select></div>
      <div class="field"><label for="dl-s">Status</label><select id="dl-s" data-input="dlog" data-key="status"><option value="">Any status</option>${Object.entries(STATUS_LABEL).map(([k, l]) => raw(`<option value="${k}"${f.status === k ? " selected" : ""}>${esc(l)}</option>`))}</select></div>
      <div class="field" style="flex:0 0 auto">${btn("Export CSV", { act: "dl-export", data: { id: "" }, ic: "download", id: "dl-export" })}</div></form></section>
    <div class="mt" id="dl-rows">${deliveryLogRows(c)}</div>`;
}
void join; void squadMembers; void Safe; void (null as unknown as Student);
