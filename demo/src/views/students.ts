import type { Student } from "../types";
import { Safe, esc, h, join, raw } from "../ui/h";
import { avatar, domainChip, empty, eyebrow, hl, notice, table, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { FLAG_LABEL } from "../logic/flags";
import { scopedStudents } from "../logic/access";
import { currentSeasonId } from "../logic/access";
import { fullName, squadsOfStudent } from "../logic/summary";
import { earnedEvidence } from "../logic/readiness";
import { hasMediaConsent } from "../logic/consent";
import type { Ctx } from "./ctx";
import { hidden, plural, shown, studentHref } from "./ctx";

export const listFilters = { q: "", year: "", squad: "", flag: "", inProgramme: "" };

export function matches(c: Ctx, s: Student): boolean {
  const f = listFilters, d = c.data;
  const q = f.q.trim().toLowerCase();
  if (q && !(shown(c, s).toLowerCase().includes(q) || (!hidden(c, s) && (s.misId.toLowerCase().includes(q) || (s.nameAr ?? "").includes(f.q.trim()))))) return false;
  if (f.year && String(s.year) !== f.year) return false;
  const sqs = squadsOfStudent(d, s.id).map((x) => x.id);
  if (f.squad && !sqs.includes(f.squad)) return false;
  if (f.inProgramme === "yes" && !sqs.length) return false;
  if (f.inProgramme === "no" && sqs.length) return false;
  const flags = d.flags.filter((x) => x.studentId === s.id && !x.resolvedOn);
  if (f.flag === "any" && !flags.length) return false;
  if (f.flag && f.flag !== "any" && !flags.some((x) => x.kind === f.flag)) return false;
  return true;
}

export function studentRows(c: Ctx): Safe {
  const d = c.data;
  const all = scopedStudents(d, c.me).sort((a, b) => (a.family + a.given < b.family + b.given ? -1 : 1));
  const list = all.filter((s) => matches(c, s));
  if (!list.length) return empty("No students match", "Try another name, or clear the filters.");
  const rowsShown = list.slice(0, 60);
  return h`<p class="small muted" role="status" aria-live="polite">Showing ${rowsShown.length} of ${all.length}${list.length !== all.length ? ` (${list.length} match)` : ""}</p>
    ${table({
      caption: "Students",
      head: [{ label: "Student" }, { label: "Year", num: true }, { label: "Squads" }, { label: "Needs attention" }, { label: "Skills", num: true }],
      rows: rowsShown.map((s) => {
        const flags = d.flags.filter((x) => x.studentId === s.id && !x.resolvedOn);
        const sqs = squadsOfStudent(d, s.id);
        return [
          h`<a href="${studentHref(s.id)}"><strong>${shown(c, s)}</strong></a><span class="muted small" style="display:block">${hidden(c, s) ? "No media consent" : s.misId}</span>`,
          s.year,
          sqs.length ? join(sqs.map((q) => h`<span class="tag outline">${q.name}</span>`), " ") : h`<span class="muted small">Not in a squad</span>`,
          flags.length ? join(flags.map((f) => tag(FLAG_LABEL[f.kind], f.kind === "stretch" ? "accent" : "warn", f.kind === "stretch" ? "trend" : "flag")), " ") : h`<span class="muted small">None</span>`,
          earnedEvidence(d.awards, s.id).size,
        ];
      }),
    })}${list.length > rowsShown.length ? h`<p class="small muted mt-s">Showing the first ${rowsShown.length}. Use the search or filters to narrow the list.</p>` : ""}`;
}

export function studentsView(c: Ctx): Safe {
  const d = c.data;
  const sqs = d.squads.filter((s) => s.seasonId === currentSeasonId(d));
  const scope = scopedStudents(d, c.me);
  const years = [...new Set(scope.map((s) => s.year))].sort((a, b) => a - b);
  const f = listFilters;
  return h`
    <header class="page-head">${eyebrow("Students and squads")}<h1>${hl("Students")}</h1>
      <p>Search for a student to see their skills, results and suggested next steps. ${c.me.role === "teacher" ? "You can open students in your own squads." : `Everyone on the roll is listed: ${scope.length} students.`}</p></header>
    <section class="panel"><form class="filters" role="search" aria-label="Filter students" onsubmit="return false">
      <div class="field wide"><label for="f-q">Name or school ID</label><input id="f-q" type="search" data-input="students" data-key="q" value="${esc(f.q)}" placeholder="e.g. Hamda, or S00001" autocomplete="off"></div>
      <div class="field"><label for="f-year">Year group</label><select id="f-year" data-input="students" data-key="year"><option value="">All years</option>${years.map((y) => `<option value="${y}"${f.year === String(y) ? " selected" : ""}>Year ${y}</option>`).join("")}</select></div>
      <div class="field"><label for="f-squad">Squad</label><select id="f-squad" data-input="students" data-key="squad"><option value="">All squads</option>${sqs.map((s) => `<option value="${s.id}"${f.squad === s.id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select></div>
      <div class="field"><label for="f-flag">Needs attention</label><select id="f-flag" data-input="students" data-key="flag"><option value="">Anyone</option><option value="any"${f.flag === "any" ? " selected" : ""}>Any flag</option>${(["plateau", "stretch", "attendance"] as const).map((k) => `<option value="${k}"${f.flag === k ? " selected" : ""}>${FLAG_LABEL[k]}</option>`).join("")}</select></div>
      <div class="field"><label for="f-prog">In a squad</label><select id="f-prog" data-input="students" data-key="inProgramme"><option value="">All students</option><option value="yes"${f.inProgramme === "yes" ? " selected" : ""}>In the programme</option><option value="no"${f.inProgramme === "no" ? " selected" : ""}>Not in a squad</option></select></div>
    </form></section>
    <div class="mt" id="student-rows">${studentRows(c)}</div>`;
}

export function notFoundStudent(c: Ctx): Safe {
  return h`<header class="page-head"><h1>Student not found</h1></header>
    ${empty("This student is not in your squads", c.me.role === "teacher" ? "You can open students in the squads you coach. If you think someone is missing, ask a programme admin to add you to the squad." : "Check the school ID and try again.", h`<a class="btn" href="#students">${icon("arrowLeft", 16)}<span>Back to students</span></a>`)}`;
}
void notice; void domainChip; void avatar; void raw; void plural; void hasMediaConsent;
