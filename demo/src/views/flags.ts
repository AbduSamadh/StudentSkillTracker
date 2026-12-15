import { h, raw, Safe } from "../ui/h";
import { btn, empty, eyebrow, hl, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { form } from "../ui/forms";
import { FLAG_HINT, FLAG_LABEL, factsLine, type FlagFinding } from "../logic/flags";
import { scopedStudents } from "../logic/access";
import { fullName } from "../logic/summary";
import { fmtDate } from "../logic/dates";
import type { Flag, FlagKind } from "../types";
import type { Ctx } from "./ctx";
import { plural, shown, studentHref } from "./ctx";

const hid = (c: Ctx, s: import("../types").Student) => shown(c, s) !== fullName(s);
export const fl = () => form("flags", { kind: "" });

export function flagsView(c: Ctx): Safe {
  const d = c.data, f = fl();
  const scope = new Set(scopedStudents(d, c.me).map((s) => s.id));
  const open = d.flags.filter((x) => !x.resolvedOn && scope.has(x.studentId) && (!f.kind || x.kind === f.kind));
  const closed = d.flags.filter((x) => x.resolvedOn && x.resolvedBy !== "system" && scope.has(x.studentId));
  const kinds: FlagKind[] = ["plateau", "stretch", "attendance"];
  const count = (k: string) => d.flags.filter((x) => !x.resolvedOn && scope.has(x.studentId) && (!k || x.kind === k)).length;
  const card = (x: Flag) => { const s = d.students.find((y) => y.id === x.studentId)!; return h`<article class="panel mt-s"><div class="row between"><h3><a href="${studentHref(s.id)}">${shown(c, s)}</a> <span class="muted small">Year ${s.year}</span></h3>${tag(FLAG_LABEL[x.kind], x.kind === "stretch" ? "accent" : "warn", x.kind === "stretch" ? "trend" : "flag")}</div>
    <p class="mt-s">${hid(c, s) ? x.explanation.replace(fullName(s), shown(c, s)) : x.explanation}</p>
    <dl class="kv mt-s"><dt>The rule</dt><dd>${x.rule}</dd><dt>The facts</dt><dd>${factsLine(x as unknown as FlagFinding)}</dd><dt>Raised</dt><dd>${fmtDate(x.raisedOn)}</dd></dl>
    <p class="small muted mt-s">${FLAG_HINT[x.kind]} This is an assessment of skills and participation, never of the student's character.</p>
    <div class="row mt">${btn("Mark as dealt with", { act: "flag-resolve", data: { id: x.id }, ic: "check", kind: "primary", sm: true })}<a class="btn sm" href="${studentHref(s.id, x.kind === "stretch" ? "next" : "skills")}">${icon("arrowRight", 16)}<span>${x.kind === "stretch" ? "See next steps" : "Open the record"}</span></a></div></article>`; };
  return h`<header class="page-head">${eyebrow("Students and squads")}<h1>Students to ${hl("check")} on</h1><p>Progress has stalled, they need more challenge, or attendance has dropped. Each one shows the rule that raised it and the facts behind it.</p></header>
    <div class="row between"><div class="chips" role="group" aria-label="Filter by kind"><button type="button" class="chip plain" data-act="fl-kind" data-kind="" aria-pressed="${f.kind === ""}">All <span class="count">${count("")}</span></button>${kinds.map((k) => raw(`<button type="button" class="chip plain" data-act="fl-kind" data-kind="${k}" aria-pressed="${f.kind === k}">${FLAG_LABEL[k]} <span class="count">${count(k)}</span></button>`))}</div>${btn("Check again now", { act: "fl-check", ic: "reset", id: "fl-check" })}</div>
    <p class="small muted mt-s" role="status" id="fl-status"></p>
    ${open.length ? open.map(card) : empty("Nobody to check on", "When progress stalls, someone is ready for more challenge, or attendance drops, they appear here. Use Check again now after recording new skills.")}
    ${closed.length ? h`<section class="mt-l"><h2 style="font-size:18px">Dealt with <span class="tag">${closed.length}</span></h2><ul class="list mt-s">${closed.map((x) => { const s = d.students.find((y) => y.id === x.studentId)!; return h`<li><div class="li-main"><strong>${shown(c, s)}: ${FLAG_LABEL[x.kind]}</strong><span class="li-sub">${fmtDate(x.resolvedOn!)} by ${d.people.find((p) => p.id === x.resolvedBy)?.name ?? x.resolvedBy}${x.note ? ` · “${x.note}”` : ""}</span></div>${tag("Dealt with", "ok", "check")}</li>`; })}</ul></section>` : ""}`;
}
void plural;
