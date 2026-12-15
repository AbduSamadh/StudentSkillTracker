import { h, raw, esc, Safe } from "../ui/h";
import { btn, empty, eyebrow, hl, notice } from "../ui/components";
import { form } from "../ui/forms";
import { can, currentSeasonId } from "../logic/access";
import { emergencyAudience, gate, gateSummary } from "../logic/messaging";
import { nowIso } from "../store";
import type { Ctx } from "./ctx";
import { plural } from "./ctx";

export const em = () => form("emergency", { reason: "", en: "", ar: "", all: true, squadIds: [] as string[], sent: "" as string });

export function emergencyView(c: Ctx): Safe {
  const d = c.data, f = em();
  if (!can(c.me, "emergency_broadcast")) return empty("Only the school leader can send an emergency message", "This protects the one message that skips quiet hours and the weekly cap.");
  const squads = d.squads.filter((s) => s.seasonId === currentSeasonId(d));
  const ids = emergencyAudience(c.state, f.all ? "all" : f.squadIds);
  const rows = ids.length ? gate(c.state, { type: "emergency", studentIds: ids, at: nowIso(), emergency: true }) : [];
  const sm = gateSummary(rows);
  const sent = f.sent ? d.messages.find((m) => m.id === f.sent) : undefined;
  return h`<header class="page-head">${eyebrow("Parents")}<h1>${hl("Emergency")} message</h1><p>For safety and urgent school news. It goes out at once, skipping quiet hours and the weekly cap. It does not skip consent: a family with no contact on file, or who withdrew consent, is still not reached, and the list below says so.</p></header>
    ${sent ? h`<div class="mb">${notice("ok", "Emergency message sent", h`<p>${sent.reason}</p><a href="#message-${sent.id}">Open the delivery log for it</a>`)}</div><div class="mt"></div>` : ""}
    <section class="panel steps"><section><h2><span class="step-n">1</span>Why is it being sent?</h2><div class="field"><label for="em-r">Reason (kept in the Activity log; at least 10 characters)</label><input id="em-r" type="text" data-input="form" data-form="emergency" data-key="reason" value="${f.reason}" placeholder="e.g. Road closure on the school route"></div></section>
      <section><h2><span class="step-n">2</span>What does it say?</h2><div class="gridform"><div class="field"><label for="em-en">English</label><textarea id="em-en" data-input="form" data-form="emergency" data-key="en">${f.en}</textarea></div><div class="field"><label for="em-ar">Arabic</label><textarea id="em-ar" dir="rtl" lang="ar" data-input="form" data-form="emergency" data-key="ar">${f.ar}</textarea></div></div></section>
      <section><h2><span class="step-n">3</span>Who is it for?</h2><div class="chips" role="group" aria-label="Audience"><button type="button" class="chip plain" data-act="em-all" aria-pressed="${f.all}">Whole school</button>${squads.map((s) => raw(`<button type="button" class="chip plain" data-act="em-squad" data-id="${s.id}" aria-pressed="${!f.all && f.squadIds.includes(s.id)}">${esc(s.name)}</button>`))}</div></section>
      <section><h2><span class="step-n">4</span>Preview</h2>${rows.length ? h`<p><strong>${plural(sm.total, "family", "families")}</strong> in the audience. <strong>${sm.send}</strong> would be reached now. <strong>${sm.total - sm.send}</strong> would not: ${sm.noContact} with no contact on file, ${sm.consent} with consent withdrawn.</p><p class="small muted">Quiet hours and the weekly cap do not apply (${sm.oneAway} family${sm.oneAway === 1 ? " is" : "ies are"} one away from the cap, and would be sent anyway).</p>` : h`<p class="muted">Choose an audience.</p>`}<p class="small" role="alert" id="em-msg"></p></section>
      <div class="row">${btn("Review and send", { act: "em-ask", kind: "danger", ic: "siren", id: "em-ask" })}</div></section>`;
}
