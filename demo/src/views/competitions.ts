import type { Competition, Edition, Level } from "../types";
import { h, raw, esc, Safe } from "../ui/h";
import { btn, domainChip, empty, eyebrow, hl, levelPill, meter, notice, table, tag, TIER_LABEL, DOMAIN_ORDER } from "../ui/components";
import { icon } from "../ui/icons";
import { form, skillPicker } from "../ui/forms";
import { can, mySquads, scopedStudents } from "../logic/access";
import { effectiveRequirements, readinessFor } from "../logic/readiness";
import { clashesForEdition } from "../logic/clashes";
import { competitionOf, editionById, fullName } from "../logic/summary";
import { addDays, daysBetween, fmtDate, fmtRange, relDays, dayName } from "../logic/dates";
import type { Ctx } from "./ctx";
import { plural, shown, studentHref } from "./ctx";

export const cf = () => form("comp", { reqLevel: 3, reqWeight: 1, reqCore: false });

export function competitionsView(c: Ctx): Safe {
  const d = c.data;
  const comingEds = d.editions.filter((e) => e.endsOn >= c.today && competitionOf(d, e).status === "active").sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  const proposed = d.competitions.filter((x) => x.status === "proposed");
  const canManage = can(c.me, "manage_competitions");
  const comps = d.competitions.filter((x) => x.status === "active");
  return h`<header class="page-head">${eyebrow("Competitions")}<h1>${hl("Competitions")}</h1><p>Competitions the school enters, with dates, the skills each one needs, and which students are ready. Open an event to see who is ready, any clashes and how to register.</p></header>
    <div class="row">${can(c.me, "propose_competition") ? btn(canManage ? "Add a competition" : "Suggest a competition", { act: "comp-suggest", ic: "trophy", kind: "primary", id: "comp-suggest" }) : ""}</div>
    ${proposed.length ? h`<section class="panel mt" aria-labelledby="sug-h"><div class="panel-head"><h2 id="sug-h">Suggested by teachers</h2>${tag(plural(proposed.length, "waiting"), "warn", "hourglass")}</div><ul class="list">${proposed.map((p) => h`<li style="flex-wrap:wrap"><div class="li-main" style="min-width:min(100%,240px)"><strong>${p.name}</strong><span class="li-sub">${p.discipline} · ${TIER_LABEL[p.tier]} · ${p.organiser} · suggested by ${d.people.find((x) => x.id === p.proposedBy)?.name ?? "a teacher"}</span>${p.note ? h`<span class="li-sub">“${p.note}”</span>` : ""}</div>${canManage ? h`${btn("Approve", { act: "comp-approve", data: { id: p.id }, kind: "primary", sm: true, ic: "check" })}${btn("Decline", { act: "comp-decline", data: { id: p.id }, sm: true, ic: "x" })}` : tag("Waiting for an admin", "warn", "hourglass")}</li>`)}</ul></section>` : ""}
    <div class="section-title"><h2>Coming up</h2></div>
    ${comingEds.length ? h`<div class="datecards">${comingEds.map((e) => { const comp = competitionOf(d, e); return h`<a class="datecard d-${comp.discipline}" href="#edition-${e.id}" style="--dom:var(--d-${comp.discipline.toLowerCase()})"><span class="dd"><b>${Number(e.startsOn.slice(8))}</b><span>${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(e.startsOn.slice(5, 7)) - 1]}</span></span><span style="min-width:0"><strong>${e.name}</strong><span class="small muted" style="display:block">${dayName(e.startsOn)} · ${relDays(e.startsOn, c.today)} · ${TIER_LABEL[e.tier]}</span>${clashesForEdition(d, e).length ? tag("Clash", "warn", "warn") : ""}</span></a>`; })}</div>` : empty("No upcoming events", "Events appear here once an admin adds an edition with a date.")}
    <div class="section-title"><h2>All competitions</h2></div>
    ${table({ caption: "All competitions", head: [{ label: "Competition" }, { label: "Subject" }, { label: "Level" }, { label: "Organiser" }, { label: "Events", num: true }], rows: comps.map((x) => [h`<a href="#competition-${x.id}"><strong>${x.name}</strong></a>`, domainChip(x.discipline, { size: "sm" }), TIER_LABEL[x.tier], x.organiser, d.editions.filter((e) => e.competitionId === x.id).length]) })}`;
}

function reqTable(c: Ctx, comp: Competition, edition: Edition | null, canEdit: boolean): Safe {
  const d = c.data;
  const eff = edition ? effectiveRequirements(d, edition) : [];
  const rows = d.requirements.filter((r) => r.competitionId === comp.id && (edition ? r.editionId === null || r.editionId === edition.id : r.editionId === null));
  const skill = (code: string) => d.skills.find((k) => k.code === code)!;
  let list: { code: string; level: number; weight: number; core: boolean; state: "own" | "inherited" | "changed" | "removed" }[];
  if (!edition) list = rows.map((r) => ({ code: r.skillCode, level: r.level, weight: r.weight, core: r.core, state: "own" as const }));
  else {
    const codes = new Set(rows.map((r) => r.skillCode));
    list = [...codes].map((code) => {
      const ev = rows.find((r) => r.skillCode === code && r.editionId === edition.id), inh = rows.find((r) => r.skillCode === code && r.editionId === null);
      const r = ev ?? inh!;
      return { code, level: r.level, weight: r.weight, core: r.core, state: ev?.removed ? "removed" : ev ? (inh ? "changed" : "own") : "inherited" } as const;
    });
    void eff;
  }
  list.sort((a, b) => (a.code < b.code ? -1 : 1));
  if (!list.length) return empty("No skills added yet", "Add the skills a student needs to show to be ready.");
  const scope = edition ? edition.id : "";
  return h`<div class="table-wrap"><table class="data stack"><caption class="sr-only">Skills needed</caption><thead><tr><th scope="col">Skill</th><th scope="col">Level needed</th><th scope="col" class="num">Weight</th><th scope="col">Essential</th>${edition ? h`<th scope="col">Where from</th>` : ""}${canEdit ? h`<th scope="col"><span class="sr-only">Actions</span></th>` : ""}</tr></thead><tbody>${list.map((r) => { const k = skill(r.code); const dis = r.state === "removed"; return h`<tr class="edge-row d-${k.domain}"${dis ? raw(' style="opacity:.6"') : ""}>
    <th scope="row" data-label="Skill"><strong${dis ? raw(' style="text-decoration:line-through"') : ""}>${k.name}</strong><span class="muted small" style="display:block">${k.code}</span></th>
    <td data-label="Level">${canEdit && !dis ? raw(`<select aria-label="Level for ${esc(k.parentEn)}" data-input="reqedit" data-field="level" data-code="${r.code}" data-comp="${comp.id}" data-edition="${scope}" data-fid="rl-${r.code}">${[1, 2, 3, 4].map((l) => `<option value="${l}"${l === r.level ? " selected" : ""}>${l} ${["", "Starting", "Developing", "Secure", "Advanced"][l]}</option>`).join("")}</select>`) : levelPill(r.level)}</td>
    <td class="num" data-label="Weight">${canEdit && !dis ? raw(`<input type="number" step="0.5" min="0.5" max="5" style="width:84px" aria-label="Weight for ${esc(k.parentEn)}" data-input="reqedit" data-field="weight" data-code="${r.code}" data-comp="${comp.id}" data-edition="${scope}" data-fid="rw-${r.code}" value="${r.weight}">`) : r.weight}</td>
    <td data-label="Essential">${canEdit && !dis ? raw(`<label class="opt" style="min-height:44px"><input type="checkbox" data-input="reqedit" data-field="core" data-code="${r.code}" data-comp="${comp.id}" data-edition="${scope}" data-fid="rc-${r.code}"${r.core ? " checked" : ""}><span>Essential</span></label>`) : r.core ? tag("Essential", "bad", "lock") : "No"}</td>
    ${edition ? h`<td data-label="Where from">${r.state === "inherited" ? tag("From the competition", "outline") : r.state === "changed" ? tag("Changed for this event", "spark") : r.state === "removed" ? tag("Removed for this event", "warn", "ban") : tag("Added for this event", "spark")}</td>` : ""}
    ${canEdit ? h`<td data-label="">${dis ? btn("Put back", { act: "req-restore", data: { code: r.code, edition: scope, comp: comp.id }, sm: true, ic: "reset" }) : btn("Remove", { act: "req-remove", data: { code: r.code, edition: scope, comp: comp.id }, sm: true, ic: "x" })}</td>` : ""}</tr>`; })}</tbody></table></div>`;
}

function addReqForm(c: Ctx, comp: Competition, editionId: string): Safe {
  const f = cf();
  return h`<div class="panel mt" style="background:var(--surface-2);box-shadow:none"><h3>Add a skill</h3>${skillPicker(c.data.skills, "req-" + comp.id + editionId, "Pick the skill by name")}
    <div class="gridform mt-s"><div class="field"><label for="rq-l">Level needed</label><select id="rq-l" data-input="form" data-form="comp" data-key="reqLevel" data-num="1">${[1, 2, 3, 4].map((l) => raw(`<option value="${l}"${f.reqLevel === l ? " selected" : ""}>${l} ${["", "Starting", "Developing", "Secure", "Advanced"][l]}</option>`))}</select></div>
    <div class="field"><label for="rq-w">Weight</label><input id="rq-w" type="number" step="0.5" min="0.5" max="5" data-input="form" data-form="comp" data-key="reqWeight" data-num="1" value="${f.reqWeight}"><span class="hint">How much it counts. 1 is normal; 2 counts double.</span></div>
    <label class="opt" style="align-self:end"><input type="checkbox" data-input="form" data-form="comp" data-key="reqCore"${f.reqCore ? " checked" : ""}><span>Essential: a student cannot be ready without it</span></label></div>
    <div class="row mt-s">${btn("Add skill", { act: "req-add", data: { comp: comp.id, edition: editionId }, kind: "primary", ic: "check", sm: true })}<span class="small" role="alert" id="rq-msg"></span></div></div>`;
}

export function competitionView(c: Ctx, id: string): Safe {
  const d = c.data;
  const comp = d.competitions.find((x) => x.id === id);
  if (!comp) return empty("Competition not found", "It may have been declined.", btn("Back to competitions", { href: "#competitions", ic: "arrowLeft" }));
  const canEdit = can(c.me, "manage_competitions");
  const eds = d.editions.filter((e) => e.competitionId === id).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  return h`<header class="page-head"><a href="#competitions" class="small">${icon("arrowLeft", 14)} All competitions</a><p class="eyebrow mt-s">${TIER_LABEL[comp.tier]} · ${comp.organiser}</p><h1>${comp.name}</h1><p>${domainChip(comp.discipline)} ${comp.format === "team" ? "Team entry" : "Individual entry"}${comp.status === "proposed" ? " · Suggested, waiting for an admin" : ""}</p></header>
    <section class="panel"><div class="panel-head"><h2>Skills needed</h2></div><p class="small muted">Set once here; every event of this competition uses them. An event can change a level or drop a skill.${canEdit ? "" : " A programme admin edits these."}</p><div class="mt-s">${reqTable(c, comp, null, canEdit)}</div>${canEdit ? addReqForm(c, comp, "") : ""}</section>
    <section class="panel mt"><div class="panel-head"><h2>Events</h2>${canEdit ? btn("Add an event (edition)", { act: "ed-add", data: { comp: comp.id }, ic: "calendar", sm: true, kind: "primary", id: "ed-add" }) : ""}</div>
      ${eds.length ? h`<ul class="list">${eds.map((e) => h`<li class="edge d-${comp.discipline}"><div class="li-main"><strong><a href="#edition-${e.id}">${e.name}</a></strong><span class="li-sub">${fmtRange(e.startsOn, e.endsOn)} · ${e.venue}${e.fee ? ` · AED ${e.fee}` : ""}</span></div>${e.endsOn < c.today ? tag("Finished", "outline") : tag(relDays(e.startsOn, c.today), "accent")}</li>`)}</ul>` : empty("No events yet", "Each year's event is an edition. An admin adds it with its dates.")}</section>`;
}

export function editionView(c: Ctx, id: string): Safe {
  const d = c.data;
  const e = d.editions.find((x) => x.id === id);
  if (!e) return empty("Event not found", "", btn("Back to competitions", { href: "#competitions", ic: "arrowLeft" }));
  const comp = competitionOf(d, e);
  const canEdit = can(c.me, "manage_competitions");
  const clashes = clashesForEdition(d, e);
  const thr = Math.round(d.settings.readinessThreshold * 100);
  const scope = new Set(scopedStudents(d, c.me).map((s) => s.id));
  const elig = d.students.filter((s) => s.status === "active" && (e.yearMin == null || s.year >= e.yearMin) && (e.yearMax == null || s.year <= e.yearMax) && scope.has(s.id));
  const ranked = elig.map((s) => ({ s, r: readinessFor(d, s.id, e) })).filter((x) => x.r.score !== null).sort((a, b) => (b.r.percent ?? 0) - (a.r.percent ?? 0) || (a.s.family < b.s.family ? -1 : 1));
  const readyN = ranked.filter((x) => x.r.ready).length;
  const squadsIn = d.targets.filter((t) => t.editionId === id).map((t) => d.squads.find((s) => s.id === t.squadId)!);
  const kit = d.kitRequests.filter((k) => k.editionId === id);
  const notIn = d.squads.filter((s) => s.seasonId === e.seasonId && !squadsIn.some((q) => q.id === s.id));
  return h`<header class="page-head"><a href="#competition-${comp.id}" class="small">${icon("arrowLeft", 14)} ${comp.name}</a><p class="eyebrow mt-s">${TIER_LABEL[e.tier]}${e.stage ? ` · ${e.stage}` : ""}</p><h1>${e.name}</h1><p>${fmtRange(e.startsOn, e.endsOn)} · ${relDays(e.startsOn, c.today)} · ${e.venue}</p>
    <div class="row mt-s">${can(c.me, "request_kit") ? btn("Request kit for this event", { act: "kit-request", data: { id }, ic: "package", id: "kit-request" }) : ""}${e.registrationUrl ? h`<a class="btn" href="${e.registrationUrl}">${icon("arrowRight", 16)}<span>Register on the organiser's site</span></a>` : ""}</div></header>
    <div class="cols even">
      <section class="panel"><div class="panel-head"><h2>Details</h2></div><dl class="kv"><dt>Dates</dt><dd>${fmtRange(e.startsOn, e.endsOn)}</dd><dt>Venue</dt><dd>${e.venue}</dd><dt>Entry fee</dt><dd>${e.fee ? `AED ${e.fee}` : "None"}</dd><dt>Expected field</dt><dd>${e.expectedField ?? "Not known"}</dd><dt>Eligible years</dt><dd>${e.yearMin ? `Years ${e.yearMin} to ${e.yearMax ?? 13}` : "All years"}</dd><dt>Registration</dt><dd>${e.regOpens ? `Opens ${fmtDate(e.regOpens)}${e.regCloses ? `, closes ${fmtDate(e.regCloses)}` : ""}` : "Not set"}</dd></dl></section>
      <section class="panel"><div class="panel-head"><h2>Squads entered</h2></div>${squadsIn.length ? h`<ul class="list">${squadsIn.map((q) => h`<li><div class="li-main"><strong><a href="#squad-${q.id}">${q.name}</a></strong></div></li>`)}</ul>` : h`<p class="muted">No squad is entered yet.</p>`}
        ${canEdit && notIn.length ? h`<div class="row mt-s"><div class="field grow"><label for="ed-sq" class="sr-only">Squad to enter</label><select id="ed-sq" data-fid="ed-sq">${notIn.map((q) => raw(`<option value="${q.id}">${esc(q.name)}</option>`))}</select></div>${btn("Enter squad", { act: "ed-enter", data: { id }, sm: true, ic: "check" })}</div>` : ""}
        ${kit.length ? h`<p class="eyebrow mt">Kit requests</p><ul class="list">${kit.map((k) => h`<li><div class="li-main"><strong>${d.people.find((p) => p.id === k.requestedBy)?.name}</strong><span class="li-sub">${k.text}</span></div>${tag(k.status === "open" ? "Waiting" : k.status, "warn", "hourglass")}</li>`)}</ul>` : ""}</section></div>
    <section class="panel mt" aria-labelledby="cl-h"><div class="panel-head"><h2 id="cl-h">Clashes</h2></div>${clashes.length ? h`<ul class="list">${clashes.map((k) => h`<li><div class="li-main"><strong>${k.kind === "exam_window" ? `Exam window: ${k.name}` : `${k.squadName} is entered in two events at once`}</strong><span class="li-sub">${k.reason}${k.kind === "exam_window" && k.years ? ` Affects Years ${k.years.join(", ")}.` : k.kind === "exam_window" ? " Affects every year group." : ""}</span></div>${tag("Clash", "warn", "warn")}</li>`)}</ul>` : notice("ok", "No clashes with exams or other events.", "")}</section>
    <section class="panel mt"><div class="panel-head"><h2>Skills needed for this event</h2></div><p class="small muted">Inherited from the competition unless changed for this event.${canEdit ? "" : " A programme admin edits these."}</p><div class="mt-s">${reqTable(c, comp, e, canEdit)}</div>${canEdit ? addReqForm(c, comp, e.id) : ""}</section>
    <section class="panel mt"><div class="panel-head"><h2>Students who can enter, most ready first</h2>${tag(`${readyN} ready of ${ranked.length}`, readyN ? "ok" : "outline")}</div><p class="small muted">Readiness is worked out from each student's approved skills. Ready means ${thr}% or more and every essential skill met.${c.me.role === "teacher" ? " You see students in your squads." : ""}</p>
      ${ranked.length ? h`<div class="mt-s">${table({ caption: "Eligible students", head: [{ label: "Student" }, { label: "Year", num: true }, { label: "Readiness" }, { label: "Status" }], rows: ranked.slice(0, 40).map((x) => [h`<a href="${studentHref(x.s.id, "readiness")}">${shown(c, x.s)}</a>`, x.s.year, meter(x.r.percent, thr, { short: !x.r.ready }), x.r.ready ? tag("Ready", "ok", "circleCheck") : tag(x.r.coreGaps.length ? "Essential skill missing" : "Not yet", "warn")]) })}</div>${ranked.length > 40 ? h`<p class="small muted mt-s">Showing the 40 most ready.</p>` : ""}` : empty("Nobody to show", "No student in your view is eligible, or the event has no skill requirements yet.")}</section>`;
}
void addDays; void daysBetween; void DOMAIN_ORDER;
