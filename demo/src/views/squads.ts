import { h, raw, esc, Safe } from "../ui/h";
import { btn, shortName, domainChip, empty, eyebrow, hl, meter, notice, table, tag, TIER_LABEL } from "../ui/components";
import { icon } from "../ui/icons";
import { form } from "../ui/forms";
import { mySquads, squadMembers, currentSeasonId } from "../logic/access";
import { squadReadiness } from "../logic/recommendations";
import { nextEditionFor, squadCard, fullName } from "../logic/summary";
import { fmtRange, fmtShort, relDays } from "../logic/dates";
import type { Ctx } from "./ctx";
import { hidden, plural, shown, studentHref } from "./ctx";

export const squadUi = () => form("squadui", { pick: {} as Record<string, string> });

export function squadsView(c: Ctx): Safe {
  const d = c.data;
  const list = c.me.role === "teacher" ? mySquads(d, c.me) : d.squads.filter((s) => s.seasonId === currentSeasonId(d));
  const cards = list.map((s) => squadCard(d, s, c.today));
  return h`<header class="page-head">${eyebrow("Students and squads")}<h1>${hl("Squads")}</h1><p>Groups of students who train and compete together. Open one to see its students and how ready they are for upcoming competitions.</p></header>
    ${cards.length ? h`<div class="grid-cards">${cards.map((s) => h`<article class="panel"><div class="row between"><h2 style="font-size:18px"><a href="#squad-${s.squad.id}">${s.squad.name}</a></h2>${domainChip(s.squad.discipline)}</div>
      <p class="small muted mt-s">${plural(s.members.length, "student")} · coach ${d.people.find((p) => p.id === s.squad.coachId)?.name}</p>
      ${s.edition ? h`<p class="mt"><strong>${s.edition.name}</strong></p><p class="small muted">${fmtRange(s.edition.startsOn, s.edition.endsOn)} · ${relDays(s.edition.startsOn, c.today)}</p><div class="row mt-s"><span class="small">Ready ${s.ready} of ${s.total}</span>${meter(s.total ? Math.round((s.ready / s.total) * 100) : 0, null, { label: "Share ready" })}</div>` : h`<p class="mt muted">This squad is not entered in any upcoming competition.</p>`}
      <div class="mt">${btn("Open squad", { href: `#squad-${s.squad.id}`, ic: "arrowRight", sm: true })}</div></article>`)}</div>` : empty("No squads yet", "A programme admin creates squads and adds coaches.")}`;
}

export function squadView(c: Ctx, id: string): Safe {
  const d = c.data;
  const sq = d.squads.find((s) => s.id === id);
  if (!sq || (c.me.role === "teacher" && sq.coachId !== c.me.id)) return empty("Squad not found", "You can open squads you coach.", btn("Back to squads", { href: "#squads", ic: "arrowLeft" }));
  const sr = squadReadiness(d, id, c.today);
  const pick = squadUi().pick[id] ?? sr.editions[0]?.edition.id;
  const per = sr.editions.find((e) => e.edition.id === pick) ?? sr.editions[0];
  const members = squadMembers(d, id);
  const allM = d.memberships.filter((m) => m.squadId === id);
  const thr = sr.thresholdPercent;
  const name = (sid: string) => { const s = d.students.find((x) => x.id === sid)!; return h`<a href="${studentHref(sid)}">${shown(c, s)}</a>`; };
  const canEdit = c.me.role !== "leader" && (c.me.role === "admin" || sq.coachId === c.me.id);
  const cal = `https://falconheights.example/calendar/${sq.id}.ics`;
  return h`<header class="page-head"><a href="#squads" class="small">${icon("arrowLeft", 14)} All squads</a><p class="eyebrow mt-s">Squad · ${d.people.find((p) => p.id === sq.coachId)?.name}</p><h1>${sq.name}</h1><p>${plural(members.length, "student")} · ${domainChip(sq.discipline)}</p></header>
    <section class="panel" aria-labelledby="sr-h"><div class="panel-head"><h2 id="sr-h">Readiness</h2>${tag("Worked out", "outline", "gauge")}</div>
      ${per ? h`<fieldset><legend class="sr-only">Event</legend><div class="chips" role="group" aria-label="Events">${sr.editions.map((e) => raw(`<button type="button" class="chip plain" data-act="sq-pick" data-squad="${id}" data-edition="${e.edition.id}" aria-pressed="${e.edition.id === per.edition.id}">${esc(e.edition.name)}<span class="tag ${e.readyCount === e.memberCount ? "ok" : "warn"}" style="margin-inline-start:4px">${e.readyCount} of ${e.memberCount} ready</span></button>`))}</div></fieldset>
      <p class="mt"><span class="big-num">${per.readyCount}</span> <span class="muted">of ${per.memberCount} ready for</span> <strong>${per.edition.name}</strong> <span class="muted">(${fmtRange(per.edition.startsOn, per.edition.endsOn)}, ${relDays(per.edition.startsOn, c.today)}). Ready means ${thr}% or more and every essential skill met.</span></p>
      <div class="mt-s">${table({ caption: "Students and their readiness", head: [{ label: "Student" }, { label: "Readiness" }, { label: "Gaps", num: true }, { label: "What is missing" }], rows: [...per.results].sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0)).map((r) => [name(r.studentId), r.percent === null ? "n/a" : h`${meter(r.percent, thr, { short: !r.ready })} ${r.ready ? tag("Ready", "ok", "circleCheck") : tag("Not yet", "warn")}`, r.gaps.length, r.gaps.length ? h`${r.gaps.slice(0, 3).map((g) => h`<span class="tag ${g.req.core ? "bad" : "outline"}" title="${g.req.skill.name} (${g.req.skill.code})" style="white-space:normal;margin:2px 4px 2px 0">${shortName(g.req.skill.name, 34)}${g.req.core ? " · essential" : ""}</span>`)}${r.gaps.length > 3 ? h`<span class="small muted">+${r.gaps.length - 3} more</span>` : ""}` : h`<span class="muted small">Nothing</span>`]) })}</div>` : notice("info", "This squad is not entered in any upcoming competition", "Readiness is worked out against the competitions a squad is entered for. A programme admin can enter the squad from the competition's page.")}
    </section>
    ${per ? h`<div class="cols even mt">
      <section class="panel"><div class="panel-head"><h2>Shared gap list</h2></div><p class="small muted">Skills missing across the squad, ranked by how many students closing them would make ready.</p>
        ${per.gaps.length ? h`<ol class="list mt-s" style="list-style:none">${per.gaps.slice(0, 8).map((g) => h`<li class="edge d-${g.skill.domain}" style="flex-wrap:wrap"><div class="li-main" style="min-width:min(100%,220px)"><strong>${g.skill.name}</strong><span class="li-sub"><span class="faint-code">${g.skill.code}</span> · needs level ${g.level} · ${g.students.length} of ${per.memberCount} students have it as a gap</span></div>${g.unblocks ? tag(`Closing this would make ${g.unblocks} ready`, "ok", "trend") : tag("Would not make anyone ready alone", "outline")}${g.core ? tag("Essential", "bad", "lock") : ""}</li>`)}</ol>` : notice("ok", "No gaps", "Everyone meets every requirement.")}</section>
      <section class="panel"><div class="panel-head"><h2>Students grouped by what they are missing</h2></div>
        ${per.clusters.length ? h`<ul class="list">${per.clusters.map((k) => h`<li style="flex-wrap:wrap"><div class="li-main" style="min-width:min(100%,220px)"><strong>${plural(k.skillsAway, "skill")} away</strong><span class="li-sub">${k.studentIds.map((sid) => { const s = d.students.find((x) => x.id === sid)!; return hidden(c, s) ? shown(c, s) : s.given; }).join(", ")} · missing ${k.missing.map((code) => shortName(d.skills.find((x) => x.code === code)!.name, 40)).join("; ")}</span></div>${tag(`${k.studentIds.length} student${k.studentIds.length === 1 ? "" : "s"}`, "outline")}</li>`)}</ul>` : notice("ok", "Everyone is ready", "")}</section></div>
    <section class="panel mt"><div class="panel-head"><h2>Suggested focus for the next sessions</h2>${tag("Worked out", "outline", "gauge")}</div>${sr.focus.length ? h`<ol class="list" style="list-style:none">${sr.focus.map((f, i) => h`<li><span class="big-num" aria-hidden="true">${i + 1}</span><div class="li-main"><strong>${f.text}</strong></div></li>`)}</ol>` : h`<p class="muted">Nothing to practise: every requirement is met.</p>`}</section>` : ""}
    <section class="panel mt"><div class="panel-head"><h2>Students and roles</h2></div>
      <ul class="list">${allM.filter((m) => m.status === "active").map((m) => h`<li><div class="li-main"><strong>${name(m.studentId)}</strong><span class="li-sub">Role: ${m.role}${m.reserve ? " · reserve" : ""} · joined ${m.joinedOn}</span></div>${m.reserve ? tag("Reserve", "outline") : ""}${canEdit ? btn("Withdraw", { act: "sq-withdraw", data: { squad: id, student: m.studentId }, sm: true, ic: "x", kind: "ghost" }) : ""}</li>`)}</ul>
      ${allM.some((m) => m.status === "withdrawn") ? h`<p class="eyebrow mt">Withdrawn</p><ul class="list">${allM.filter((m) => m.status === "withdrawn").map((m) => h`<li><div class="li-main"><strong>${name(m.studentId)}</strong><span class="li-sub">Withdrawn from this squad. Their record and results stay.</span></div>${tag("Withdrawn", "outline")}</li>`)}</ul>` : ""}</section>
    <div class="cols even mt">
      <section class="panel"><div class="panel-head"><h2>Competitions this squad is entered for</h2></div>${d.targets.filter((t) => t.squadId === id).length ? h`<ul class="list">${d.targets.filter((t) => t.squadId === id).map((t) => { const e = d.editions.find((x) => x.id === t.editionId)!; return h`<li><div class="li-main"><strong><a href="#edition-${e.id}">${e.name}</a></strong><span class="li-sub">${fmtRange(e.startsOn, e.endsOn)} · ${TIER_LABEL[e.tier]}</span></div></li>`; })}</ul>` : h`<p class="muted">None yet.</p>`}</section>
      <section class="panel"><div class="panel-head"><h2>Add to my calendar</h2></div><p class="small muted">A calendar link for this squad's sessions and events. Paste it into your calendar app.</p><div class="field mt-s"><label for="cal-link" class="sr-only">Calendar link</label><input id="cal-link" type="text" readonly value="${cal}"></div><div class="row mt-s">${btn("Copy link", { act: "copy-cal", data: { text: cal }, ic: "file", sm: true })}</div></section></div>`;
}
void nextEditionFor; void fmtShort;
