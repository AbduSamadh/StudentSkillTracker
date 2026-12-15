import type { Student } from "../types";
import { h, raw, esc, Safe } from "../ui/h";
import { btn, empty, eyebrow, hl, notice, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { form } from "../ui/forms";
import { mySquads, squadMembers, can } from "../logic/access";
import { MESSAGE_TYPES, NEGATIVE_TYPES, audience, renderFor } from "../logic/writes";
import { fmtDateTime } from "../logic/dates";
import { fullName } from "../logic/summary";
import type { Ctx } from "./ctx";
import { plural } from "./ctx";

export const mf = () => form("msg", { open: false, type: "logistics", squadIds: [] as string[], studentId: "", editionId: "e-grc-cur", meet: "06:45", pickup: "17:30", kit: "Lunch, water, school PE kit", note: "", noteAr: "", saved: "" as string });

export function messagesView(c: Ctx): Safe {
  const d = c.data, f = mf();
  const mine = c.me.role === "teacher";
  const msgs = d.messages.filter((m) => !mine || m.createdBy === c.me.id || m.status === "completed");
  const drafts = msgs.filter((m) => m.status === "draft"), hand = msgs.filter((m) => m.status === "manual_handoff"), sent = msgs.filter((m) => m.status === "completed" || m.status === "released");
  const saved = f.saved ? d.messages.find((m) => m.id === f.saved) : undefined;
  const row = (m: typeof d.messages[number]) => h`<li style="flex-wrap:wrap"><div class="li-main" style="min-width:min(100%,240px)"><strong>${m.title}</strong><span class="li-sub">By ${d.people.find((p) => p.id === m.createdBy)?.name} · ${fmtDateTime(m.createdOn)} · ${plural(audience(c.state, m.studentIds).length, "family", "families")}</span>${m.reason ? h`<span class="li-sub">${m.reason}</span>` : ""}</div>
    ${m.status === "draft" ? tag("Waiting for an approver", "warn", "hourglass") : m.status === "manual_handoff" ? tag("For personal sending", "accent", "send") : tag("Sent", "ok", "check")}
    ${m.status === "manual_handoff" ? btn("Mark as sent", { act: "msg-sent", data: { id: m.id }, sm: true, ic: "check" }) : ""}</li>`;
  return h`<header class="page-head">${eyebrow("Parents")}<h1>Parent ${hl("messages")}</h1><p>Write to families. ${mine ? "An approver checks it before it is sent." : "Drafts wait here for you to preview and release."} Attendance concerns and non-selection are never sent by the platform: you send them personally.</p></header>
    <div class="row">${btn(f.open ? "Close the form" : "Write a message", { act: "msg-toggle", ic: "message", kind: "primary", id: "msg-toggle" })}</div>
    ${saved ? h`<div class="mt">${notice(saved.status === "draft" ? "ok" : "info", saved.status === "draft" ? "Saved as a draft. It waits for an approver." : "Prepared for personal sending", saved.status === "draft" ? h`<p>An admin or leader previews it with the real families and releases it under their own name. You cannot send it yourself.</p>` : h`<p>The platform will not send this. Speak to the family yourself, then mark it as sent here.</p>`)}</div>` : ""}
    ${f.open ? composer(c) : ""}
    ${hand.length ? h`<section class="mt-l"><h2 style="font-size:18px">For personal sending <span class="tag">${hand.length}</span></h2><ul class="list mt-s">${hand.map(row)}</ul></section>` : ""}
    <section class="mt-l"><h2 style="font-size:18px">Waiting for an approver <span class="tag">${drafts.length}</span></h2>${drafts.length ? h`<ul class="list mt-s">${drafts.map(row)}</ul>${can(c.me, "release_messages") ? notice("info", "Preview and release arrive in the families build", "You will preview each message with the real families, then release it under your name.") : ""}` : h`<div class="mt-s">${empty("No drafts waiting", "Write a message above. It waits here for an approver.")}</div>`}</section>
    ${sent.length ? h`<section class="mt-l"><h2 style="font-size:18px">Sent <span class="tag">${sent.length}</span></h2><ul class="list mt-s">${sent.map(row)}</ul></section>` : ""}`;
}

function composer(c: Ctx): Safe {
  const d = c.data, f = mf();
  const squads = mySquads(d, c.me).length ? mySquads(d, c.me) : d.squads.filter((s: { seasonId: string }) => s.seasonId === d.seasons[d.seasons.length - 1].id);
  const neg = NEGATIVE_TYPES.has(f.type);
  const needsEdition = ["selection_notice", "logistics", "consent_request", "result_notification"].includes(f.type);
  const eds = d.editions.filter((e) => e.endsOn >= "2026-11-01").sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  const studs: Student[] = f.squadIds.length ? f.squadIds.flatMap((id: string) => squadMembers(d, id)) : [];
  const ids = neg ? (f.studentId ? [f.studentId] : []) : [...new Set(studs.map((s) => s.id))];
  let preview: Safe | string = "";
  if (ids.length && (f.squadIds.length || neg)) {
    const a = audience(c.state, ids)[0];
    const m = { type: f.type, editionId: needsEdition ? f.editionId : undefined, squadIds: f.squadIds, variables: vars(f) };
    const r = renderFor(c.state, m, a.studentIds, a.guardianId);
    preview = h`<p class="eyebrow">Check: what ${r.guardian.name} would read (${r.lang === "ar" ? "Arabic" : "English"})</p><div class="mail" ${r.lang === "ar" ? raw('dir="rtl" lang="ar"') : ""}><strong>${r.subject}</strong><pre>${r.body}</pre></div><p class="small muted mt-s">${plural(audience(c.state, ids).length, "family", "families")} would receive it, each in their own language and on their preferred channel.</p>`;
  }
  return h`<section class="panel mt steps"><section><h2><span class="step-n">1</span>What kind of message?</h2><div class="field"><label for="mg-t" class="sr-only">Type</label><select id="mg-t" data-input="form" data-form="msg" data-key="type" data-rerender="1">${MESSAGE_TYPES.map((t) => raw(`<option value="${t.type}"${f.type === t.type ? " selected" : ""}>${esc(t.label)}</option>`))}</select><span class="hint">${MESSAGE_TYPES.find((t) => t.type === f.type)?.help}</span></div>${neg ? h`<div class="mt-s">${notice("info", "This will not be sent by the platform", "It becomes a message prepared for you to send personally.")}</div>` : ""}</section>
    <section><h2><span class="step-n">2</span>${neg ? "Which squad and student?" : "Which squad?"}</h2><div class="chips" role="group" aria-label="Squad">${squads.map((s) => raw(`<button type="button" class="chip plain" data-act="msg-squad" data-id="${s.id}" aria-pressed="${f.squadIds.includes(s.id)}">${esc(s.name)}</button>`))}</div>
      ${neg && f.squadIds.length ? h`<div class="field mt-s"><label for="mg-s">Student</label><select id="mg-s" data-input="form" data-form="msg" data-key="studentId" data-rerender="1"><option value="">Choose a student</option>${studs.map((s) => raw(`<option value="${s.id}"${f.studentId === s.id ? " selected" : ""}>${esc(fullName(s))}</option>`))}</select></div>` : ""}</section>
    ${needsEdition ? h`<section><h2><span class="step-n">3</span>Which competition?</h2><div class="field"><label for="mg-e" class="sr-only">Competition</label><select id="mg-e" data-input="form" data-form="msg" data-key="editionId" data-rerender="1">${eds.map((e) => raw(`<option value="${e.id}"${f.editionId === e.id ? " selected" : ""}>${esc(e.name)}</option>`))}</select></div></section>` : ""}
    <section><h2><span class="step-n">${needsEdition ? 4 : 3}</span>The details</h2>${f.type === "logistics" ? h`<div class="gridform"><div class="field"><label for="mg-m">Meeting time</label><input id="mg-m" type="time" data-input="form" data-form="msg" data-key="meet" data-rerender="1" value="${f.meet}"></div><div class="field"><label for="mg-p">Pick-up time</label><input id="mg-p" type="time" data-input="form" data-form="msg" data-key="pickup" data-rerender="1" value="${f.pickup}"></div><div class="field" style="grid-column:1/-1"><label for="mg-k">What to bring</label><input id="mg-k" type="text" data-input="form" data-form="msg" data-key="kit" value="${f.kit}"></div></div>` : f.type === "celebration" ? h`<div class="field"><label for="mg-n">What you are celebrating (English)</label><textarea id="mg-n" data-input="form" data-form="msg" data-key="note">${f.note}</textarea></div><div class="field"><label for="mg-na">What you are celebrating (Arabic)</label><textarea id="mg-na" dir="rtl" data-input="form" data-form="msg" data-key="noteAr">${f.noteAr}</textarea></div>` : f.type === "result_notification" ? h`<div class="field"><label for="mg-n">How the team did</label><input id="mg-n" type="text" data-input="form" data-form="msg" data-key="note" value="${f.note}" placeholder="e.g. placed 2nd of 6 teams"></div>` : h`<p class="muted">The wording comes from the approved template. Nothing else to fill in.</p>`}</section>
    <section><h2><span class="step-n">${needsEdition ? 5 : 4}</span>Save and check</h2>${preview || h`<p class="muted">Choose a squad${neg ? " and a student" : ""} to see the message.</p>`}<p class="small" role="alert" id="mg-msg"></p></section>
    <div class="row">${btn(neg ? "Prepare for personal sending" : "Save as a draft", { act: "msg-save", kind: "primary", ic: "check", id: "msg-save" })}</div></section>`;
}
export const vars = (f: Record<string, any>): Record<string, string> => ({ meet_time: f.meet, pickup_time: f.pickup, kit_list: f.kit, celebration_note: f.note, celebration_note_ar: f.noteAr || f.note, result_summary: f.note, consent_label: "travel", consent_label_ar: "السفر" });
