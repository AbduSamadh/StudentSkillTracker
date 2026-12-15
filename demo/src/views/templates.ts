import { h, raw, esc, Safe } from "../ui/h";
import { btn, empty, eyebrow, hl, notice, tag } from "../ui/components";
import { can } from "../logic/access";
import { audience, renderFor } from "../logic/writes";
import { fmtDateTime } from "../logic/dates";
import type { Ctx } from "./ctx";

export function templatesView(c: Ctx): Safe {
  const d = c.data;
  const approver = can(c.me, "approve_templates");
  const keys = [...new Set(d.templates.map((t) => t.key))];
  return h`<header class="page-head">${eyebrow("Parents")}<h1>Message ${hl("templates")}</h1><p>The wording every message starts from, in English and Arabic. A new version waits for approval. Once approved it is used for every message released from then on; earlier messages keep the wording they were sent with.</p></header>
    ${keys.map((k) => {
      const vs = d.templates.filter((t) => t.key === k).sort((a, b) => b.version - a.version);
      const cur = vs.find((t) => t.status === "approved");
      const draft = vs.find((t) => t.status === "draft");
      const using = d.messages.filter((m) => m.status === "draft" && (m.type === k || (k === "event_logistics" && m.type === "logistics")));
      return h`<section class="panel mt"><div class="panel-head"><h2>${k.replace(/_/g, " ")}</h2><span class="row">${cur ? tag(`Version ${cur.version} in use`, "ok", "check") : ""}${draft ? tag(`Version ${draft.version} waiting`, "warn", "hourglass") : ""}</span></div>
        ${draft && cur ? h`<p class="small muted">${draft.draftNote ?? "A new version is waiting for approval."}</p><div class="cols even mt-s"><div class="mail"><p class="eyebrow">Version ${cur.version} (in use)</p><pre>${cur.bodyEn}</pre></div><div class="mail" style="border-color:var(--spark)"><p class="eyebrow">Version ${draft.version} (waiting)</p><pre>${draft.bodyEn}</pre></div></div>
          <div class="row mt">${approver ? btn(`Approve version ${draft.version}`, { act: "tpl-approve", data: { id: draft.id }, kind: "primary", ic: "check", id: "tpl-approve" }) : notice("info", "Waiting for an approver", "A programme admin or school leader approves new versions.")}</div>`
          : cur ? h`<details><summary class="small muted" style="cursor:pointer;min-height:44px;display:flex;align-items:center">See the wording</summary><div class="cols even mt-s"><div class="mail"><strong>${cur.subjectEn}</strong><pre>${cur.bodyEn}</pre></div><div class="mail" dir="rtl" lang="ar"><strong>${cur.subjectAr}</strong><pre>${cur.bodyAr}</pre></div></div></details><p class="small muted mt-s">Approved${cur.approvedBy ? ` by ${d.people.find((p) => p.id === cur.approvedBy)?.name}` : ""}.</p>` : ""}
        ${using.length && cur ? usedPreview(c, using[0], cur.version) : ""}</section>`;
    })}`;
}
function usedPreview(c: Ctx, m: Ctx["data"]["messages"][number], version: number): Safe {
  const a = audience(c.state, m.studentIds)[0];
  if (!a) return h`<span></span>`;
  const r = renderFor(c.state, m, a.studentIds, a.guardianId, "en");
  return h`<div class="mt"><p class="eyebrow">Used by the draft “${m.title}” (wording version ${version})</p><div class="mail"><strong>${r.subject}</strong><pre>${r.body}</pre></div></div>`;
}
void esc; void raw; void empty; void fmtDateTime;
