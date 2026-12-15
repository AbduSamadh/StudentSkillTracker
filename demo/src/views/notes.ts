import { h, Safe } from "../ui/h";
import { btn, empty, eyebrow, hl, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { scopedStudents } from "../logic/access";
import { halfTerm } from "../logic/dates";
import { fullName } from "../logic/summary";
import type { ProgressNote } from "../types";
import type { Ctx } from "./ctx";
import { plural, studentHref } from "./ctx";

export function notesView(c: Ctx): Safe {
  const d = c.data;
  const scope = new Set(scopedStudents(d, c.me).map((s) => s.id));
  const ht = halfTerm(c.today);
  const mine = d.notes.filter((n) => scope.has(n.studentId) && n.period === ht.id);
  const by = (st: ProgressNote["status"]) => mine.filter((n) => n.status === st);
  const card = (n: ProgressNote) => { const s = d.students.find((x) => x.id === n.studentId)!; return h`<article class="panel mt-s"><div class="row between"><h3><a href="${studentHref(s.id)}">${fullName(s)}</a></h3><span class="row">${tag(n.claim === "measured" ? "Recorded" : "Worked out", n.claim === "measured" ? "ok" : "outline", n.claim === "measured" ? "fileCheck" : "gauge")}${n.status === "approved" ? tag(`Approved${n.reviewedBy ? " by " + d.people.find((p) => p.id === n.reviewedBy)?.name : ""}`, "ok", "check") : n.status === "rejected" ? tag("Not used", "outline", "ban") : tag("Draft", "warn", "pencil")}</span></div>
    <p class="mt-s">${n.textEn}</p><details class="mt-s"><summary class="small muted" style="cursor:pointer;min-height:44px;display:flex;align-items:center">Arabic version</summary><p lang="ar" dir="rtl">${n.textAr}</p></details>
    <div class="row mt-s">${n.status === "draft" ? h`${btn("Approve", { act: "note-approve", data: { id: n.id }, kind: "primary", sm: true, ic: "check" })}${btn("Edit", { act: "note-edit", data: { id: n.id }, sm: true, ic: "pencil" })}${btn("Don't use", { act: "note-reject", data: { id: n.id }, sm: true, ic: "ban" })}` : n.status === "approved" ? btn("Edit", { act: "note-edit", data: { id: n.id }, sm: true, ic: "pencil" }) : btn("Put back as a draft", { act: "note-restore", data: { id: n.id }, sm: true, ic: "reset" })}</div></article>`; };
  return h`<header class="page-head">${eyebrow("Parents")}<h1>Progress ${hl("notes")}</h1><p>Short notes written from the data for ${ht.label}. The rules decide what is true; you decide what parents see. Only approved notes go into the half-term message.</p></header>
    <div class="row between"><span class="small muted" role="status" aria-live="polite">${plural(mine.length, "note")} for ${plural(new Set(mine.map((n) => n.studentId)).size, "student")}: ${by("draft").length} to check, ${by("approved").length} approved, ${by("rejected").length} not used.</span>${btn("Write notes for this half-term", { act: "notes-write", ic: "pen", id: "notes-write" })}</div>
    ${by("draft").length ? h`<h2 class="mt" style="font-size:18px">To check <span class="tag">${by("draft").length}</span></h2>${by("draft").map(card)}` : empty("No drafts to check", "Use Write notes for this half-term to draft notes for the students you coach. Nothing is shown to parents until you approve it.")}
    ${by("approved").length ? h`<h2 class="mt-l" style="font-size:18px">Approved <span class="tag">${by("approved").length}</span></h2>${by("approved").map(card)}` : ""}
    ${by("rejected").length ? h`<h2 class="mt-l" style="font-size:18px">Not used <span class="tag">${by("rejected").length}</span></h2>${by("rejected").map(card)}` : ""}`;
}
void icon;
