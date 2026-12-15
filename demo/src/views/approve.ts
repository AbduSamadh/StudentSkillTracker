import type { Award, Level } from "../types";
import { h, raw, esc, Safe } from "../ui/h";
import { btn, domainChip, empty, eyebrow, hl, levelPill, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { form } from "../ui/forms";
import { scopedStudents } from "../logic/access";
import { fullName } from "../logic/summary";
import { fmtDate } from "../logic/dates";
import type { Ctx } from "./ctx";
import { plural, studentHref } from "./ctx";

export const ap = () => form("approve", { sel: [] as string[], lvl: {} as Record<string, number> });

export function proposedFor(c: Ctx): Award[] {
  const scope = new Set(scopedStudents(c.data, c.me).map((s) => s.id));
  return c.data.awards.filter((a) => a.status === "proposed" && scope.has(a.studentId));
}

export function approveView(c: Ctx): Safe {
  const d = c.data, f = ap();
  const list = proposedFor(c);
  const sel = new Set(f.sel.filter((id: string) => list.some((a) => a.id === id)));
  const student = (id: string) => d.students.find((s) => s.id === id)!;
  const skill = (code: string) => d.skills.find((k) => k.code === code)!;
  const row = (a: Award) => {
    const lv = (f.lvl[a.id] ?? a.level) as Level;
    const st = student(a.studentId);
    return h`<li class="edge d-${skill(a.skillCode).domain}" style="flex-wrap:wrap">
      <button type="button" class="tap" style="width:auto;min-height:44px;flex:none" data-act="ap-tap" data-id="${a.id}" data-fid="ap-${a.id}" aria-pressed="${sel.has(a.id)}" aria-label="Select ${fullName(st)}, ${skill(a.skillCode).parentEn}"><span class="box">${sel.has(a.id) ? icon("check", 14) : ""}</span></button>
      <div class="li-main" style="min-width:min(100%,240px)"><strong><a href="${studentHref(st.id)}">${fullName(st)}</a>: ${skill(a.skillCode).parentEn}</strong>
        <span class="li-sub">${a.source === "self" ? tag("The student assessed themselves", "warn", "pencil") : tag(`From rubric: ${a.criterion?.replace("_", " ")}`, "accent", "medal")} ${fmtDate(a.on)}${a.note ? ` · “${a.note}”` : ""}</span></div>
      <div class="field" style="width:170px"><label for="lv-${a.id}" class="small">Level to approve</label><select id="lv-${a.id}" data-input="aplevel" data-id="${a.id}" data-fid="lv-${a.id}">${[1, 2, 3, 4].map((l) => raw(`<option value="${l}"${l === lv ? " selected" : ""}>${l}: ${["", "Emerging", "Developing", "Secure", "Advanced"][l]}</option>`))}</select></div></li>`;
  };
  const self = list.filter((a) => a.source === "self"), rub = list.filter((a) => a.source !== "self");
  return h`<header class="page-head">${eyebrow("Record")}<h1>${hl("Approve")} skills</h1><p>These skills were suggested by competition scores or by students themselves. They only count once a teacher approves them. Approving records your name as the teacher who confirmed the skill. You can change the level before approving.</p></header>
    ${list.length ? h`
      <div class="row"><button type="button" class="btn sm" data-act="ap-all">${icon("check", 16)}<span>Select all (${list.length})</span></button><button type="button" class="btn sm" data-act="ap-none">Clear</button><span class="small muted" role="status" aria-live="polite">Selected: ${sel.size} of ${list.length}</span></div>
      ${self.length ? h`<section class="mt"><h2 style="font-size:18px">Students' own assessments <span class="tag">${self.length}</span></h2><p class="small muted">Low confidence until you countersign.</p><ul class="list mt-s">${self.map(row)}</ul></section>` : ""}
      ${rub.length ? h`<section class="mt"><h2 style="font-size:18px">Suggested by competition scores <span class="tag">${rub.length}</span></h2><ul class="list mt-s">${rub.map(row)}</ul></section>` : ""}
      <div class="actionbar"><span class="grow small muted">${plural(sel.size, "skill")} selected. Approving records <strong>${c.me.name}</strong> as the verifier.</span>${btn(`Reject selected (${sel.size})`, { act: "ap-reject", ic: "x", id: "ap-reject" })}${btn(`Approve selected (${sel.size})`, { act: "ap-approve", kind: "primary", ic: "check", id: "ap-approve" })}</div>`
    : empty("Nothing waiting for approval", "When competition scores or students suggest a skill, it appears here for you to approve.")}`;
}
void domainChip; void levelPill; void esc;
