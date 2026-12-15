import type { Lang, Student } from "../types";
import { Safe, h, join, raw } from "../ui/h";
import { btn, domainChip, empty, eyebrow, hl, kpi, levelPill, meter, notice, tag, TIER_LABEL, DOMAIN_LABEL_AR } from "../ui/components";
import { icon, type IconName } from "../ui/icons";
import { t } from "../ui/i18n";
import { LEVEL_NAMES_AR } from "../logic/readiness";
import { competitionRecommendations } from "../logic/recommendations";
import { childrenOf, mySquads, portalOpen } from "../logic/access";
import { attentionFor, competitionOf, editionById, fullName, leaderNumbers, nextEditionFor, participantsOf, squadCard, squadsOfStudent } from "../logic/summary";
import { addDays, daysBetween, fmtDate, fmtDateAr, fmtFull, fmtRange, fmtShort, relDays } from "../logic/dates";
import { display } from "../logic/suppression";
import { earnedEvidence } from "../logic/readiness";
import type { Ctx } from "./ctx";
import { displayName, plural, studentHref } from "./ctx";

const todo = (href: string, ic: IconName, n: number | string, title: string, sub: string) =>
  h`<li><a class="todo grow" href="${href}"><span class="todo-i">${icon(ic, 20)}</span><span class="li-main"><strong>${title}</strong><span class="li-sub">${sub}</span></span><span class="todo-n">${n}</span><span class="go">${icon("chevron", 18)}</span></a></li>`;

function upcomingList(c: Ctx, days = 30) {
  const d = c.data;
  const list = d.editions.filter((e) => e.startsOn >= c.today && e.startsOn <= addDays(c.today, days)).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  if (!list.length) return empty("No events in the next 30 days", "When an event is added with a date inside the next 30 days, it appears here.");
  return h`<ul class="list">${list.map((e) => {
    const comp = competitionOf(d, e);
    return h`<li class="edge d-${comp.discipline}"><div class="li-main"><strong>${e.name}</strong><span class="li-sub">${fmtFull(e.startsOn)} · ${e.venue}</span></div><span class="col-tags">${tag(relDays(e.startsOn, c.today), "accent")}${tag(TIER_LABEL[e.tier], "outline")}</span></li>`;
  })}</ul>`;
}

// ------------------------------------------------------------------------------------------ teacher
export function teacherHome(c: Ctx): Safe {
  const d = c.data, me = c.me;
  const a = attentionFor(d, me, c.today);
  const squads = mySquads(d, me).map((sq) => squadCard(d, sq, c.today));
  const items: Safe[] = [];
  for (const s of a.registers) {
    const sq = d.squads.find((x) => x.id === s.squadId)!;
    items.push(todo("#attendance", "clipboard", 1, `Take attendance for ${sq.name}`, `Today at ${s.start}, ${s.location}. Nobody is marked yet.`));
  }
  if (a.proposed.length) items.push(todo("#approve-skills", "badgeCheck", a.proposed.length, "Skills waiting for your approval", "Suggested by competition scores or by students. They only count once you approve them."));
  if (a.flags.length) items.push(todo("#flags", "flag", a.flags.length, "Students to check on", `${[...new Set(a.flags.map((f) => f.kind))].map((k) => ({ plateau: "progress has stalled", stretch: "ready for more challenge", attendance: "attendance has dropped" })[k]).join(", ")}.`));
  if (a.notes.length) items.push(todo("#notes", "pen", a.notes.length, "Progress notes to check before parents see them", "Written from the data for this half-term. Edit, approve or leave out."));
  if (a.myDrafts.length) items.push(todo("#messages", "message", a.myDrafts.length, "Your messages waiting for an approver", "An admin or leader reads each one and releases it under their name."));
  const open = d.kitRequests.filter((k) => k.requestedBy === me.id && k.status === "open");
  if (open.length) items.push(todo("#equipment", "package", open.length, "Equipment request waiting for a decision", open[0].text));
  const myHandoffs = d.messages.filter((m) => m.status === "manual_handoff" && m.createdBy === me.id);
  if (myHandoffs.length) items.push(todo("#messages", "send", myHandoffs.length, "A message to send personally", "The platform never sends attendance concerns. Mark it sent once you have spoken to the family."));
  return h`
    <section class="hero">
      ${eyebrow(`${fmtFull(c.today)} · ${me.name}`)}
      <h1>What needs doing ${hl("today")}</h1>
      <p>${items.length ? `${plural(items.length, "thing")} waiting for you, and your ${plural(squads.length, "squad")} below.` : "Nothing is waiting for you. Your squads are below."}</p>
    </section>
    <div class="cols">
      <section class="panel" aria-labelledby="att-h">
        <div class="panel-head"><h2 id="att-h">Needs your attention</h2></div>
        ${items.length ? h`<ul class="list flush">${items}</ul>` : notice("ok", "You are all caught up", h`<p class="muted">Nothing is waiting for you. New suggestions and drafts will appear here.</p>`)}
      </section>
      <section class="panel" aria-labelledby="up-h">
        <div class="panel-head"><h2 id="up-h">Coming up in the next 30 days</h2></div>
        ${upcomingList(c)}
      </section>
    </div>
    <div class="section-title"><h2>Your squads</h2></div>
    ${squads.length ? h`<div class="grid-cards">${squads.map((s) => squadCardHtml(c, s))}</div>` : empty("You are not coaching a squad yet", "A programme admin adds coaches to squads. Once you are added, your squads appear here.")}`;
}

function squadCardHtml(c: Ctx, s: ReturnType<typeof squadCard>): Safe {
  const sq = s.squad;
  const ed = s.edition;
  const pct = s.total ? Math.round((s.ready / s.total) * 100) : null;
  return h`<article class="panel kpi-card" aria-label="${sq.name}">
    <div class="row between"><h3><a href="#squad-${sq.id}">${sq.name}</a></h3>${domainChip(sq.discipline)}</div>
    <p class="muted small mt-s">${plural(s.members.length, "student")}</p>
    ${ed ? h`<div class="mt"><p class="small muted">Next event</p><p><strong>${ed.name}</strong></p><p class="small muted">${fmtRange(ed.startsOn, ed.endsOn)} · ${relDays(ed.startsOn, c.today)}</p>
      <div class="mt-s row"><span class="small">Ready ${s.ready} of ${s.total}</span>${meter(pct, null, { label: "Share of the squad that is ready" })}</div></div>` : h`<p class="mt muted">No competition coming up</p>`}
    ${s.session ? h`<p class="small muted mt">Next session: ${fmtShort(s.session.date)}, ${s.session.start}, ${s.session.location}${s.session.date === c.today ? " (today)" : ""}</p>` : ""}
  </article>`;
}

// ------------------------------------------------------------------------------------------ admin
export function adminHome(c: Ctx): Safe {
  const d = c.data;
  const a = attentionFor(d, c.me, c.today);
  const items: Safe[] = [];
  if (a.toRelease.length) items.push(todo("#messages", "message", a.toRelease.length, "Parent messages waiting to be checked and sent", `${a.toRelease[0].title}, written by ${d.people.find((p) => p.id === a.toRelease[0].createdBy)?.name}.`));
  if (a.handoffs.length) items.push(todo("#messages", "send", a.handoffs.length, "Messages for personal sending", "Attendance concerns are never sent by the platform. A member of staff sends them personally."));
  if (a.templates.length) items.push(todo("#templates", "file", a.templates.length, "Message templates to approve", `${a.templates[0].key.replace("_", " ")}, version ${a.templates[0].version}.`));
  if (a.comps.length) items.push(todo("#competitions", "trophy", a.comps.length, "Competitions suggested by teachers", `${a.comps[0].name}, suggested by ${d.people.find((p) => p.id === a.comps[0].proposedBy)?.name}.`));
  if (a.kit.length) items.push(todo("#equipment", "package", a.kit.length, "Equipment requests to decide", a.kit[0].text));
  if (a.proposed.length) items.push(todo("#approve-skills", "badgeCheck", a.proposed.length, "Skills waiting for a teacher's approval", "Rubric suggestions and self-assessments. Teachers approve them, not admins."));
  const clashEds = d.editions.filter((e) => e.startsOn >= c.today);
  const clashes = clashEds.flatMap((e) => clashList(c, e.id));
  const missing = d.results.filter((r) => r.flags.length);
  const parts = participantsOf(d, d.seasons[d.seasons.length - 1].id).size;
  return h`
    <section class="hero">
      ${eyebrow(`${fmtFull(c.today)} · ${c.me.name}`)}
      <h1>Programme ${hl("desk")}</h1>
      <p>Releases, approvals and things that need a decision before the next events.</p>
    </section>
    <div class="kpis four">
      ${kpi({ icon: "squad", label: "Squads this season", value: String(mySquadsAll(c)), base: `${parts} students taking part`, tone: 1, compact: true })}
      ${kpi({ icon: "trophy", label: "Events, next 30 days", value: String(d.editions.filter((e) => e.startsOn >= c.today && e.startsOn <= addDays(c.today, 30)).length), base: "Dates, requirements and clashes", tone: 2, href: "#competitions" })}
      ${kpi({ icon: "badgeCheck", label: "Skills waiting", value: String(a.proposed.length), base: "Proposed, not yet counted", tone: 3, href: "#approve-skills" })}
      ${kpi({ icon: "package", label: "Kit out on loan", value: String(d.loans.filter((l) => !l.returnedOn).length), base: `${d.assets.length} items in the register`, tone: 4, href: "#equipment" })}
    </div>
    <div class="cols mt">
      <section class="panel"><div class="panel-head"><h2>Waiting on you</h2></div>
        ${items.length ? h`<ul class="list flush">${items}</ul>` : notice("ok", "You are all caught up", "")}
      </section>
      <div class="stack-v">
        <section class="panel"><div class="panel-head"><h2>Clashes to sort out</h2></div>
          ${clashes.length ? h`<ul class="list">${clashes.map((x) => h`<li><div class="li-main"><strong>${x.title}</strong><span class="li-sub">${x.reason}</span></div>${tag("Clash", "warn", "warn")}</li>`)}</ul>` : notice("ok", "No clashes", "")}
        </section>
        <section class="panel"><div class="panel-head"><h2>Data quality</h2></div>
          ${missing.length ? h`<ul class="list">${missing.map((r) => h`<li><div class="li-main"><strong>${editionById(d, r.editionId).name}: ${r.entryName}</strong><span class="li-sub">Field size not recorded. Left out of the performance index until someone adds it.</span></div>${tag("Flagged", "warn", "flag")}</li>`)}</ul>` : notice("ok", "Nothing flagged", "")}
        </section>
      </div>
    </div>
    <div class="section-title"><h2>Next 30 days</h2></div>${upcomingList(c)}`;
}
const mySquadsAll = (c: Ctx) => c.data.squads.filter((s) => s.seasonId === c.data.seasons[c.data.seasons.length - 1].id).length;

import { clashesForEdition } from "../logic/clashes";
function clashList(c: Ctx, editionId: string): { title: string; reason: string }[] {
  const e = editionById(c.data, editionId);
  return clashesForEdition(c.data, e).map((k) => ({ title: k.kind === "exam_window" ? `${e.name} and ${k.name}` : `${k.squadName} is in two events on ${fmtShort(e.startsOn)}`, reason: k.reason }));
}

// ------------------------------------------------------------------------------------------ leader
export function leaderHome(c: Ctx): Safe {
  const d = c.data;
  const n = leaderNumbers(d, c.today);
  const a = attentionFor(d, c.me, c.today);
  const next = n.upcoming[0];
  const nf = n.flagged;
  const growth = n.trend.curN - n.trend.prevN;
  return h`
    <section class="hero slim">
      ${eyebrow(`${n.season.name} season · ${fmtFull(c.today)}`)}
      <h1>The ${hl("six")} numbers</h1>
      <p>Each one shows what it is counted from. Numbers too small to share safely are withheld, with the reason.</p>
    </section>
    <div class="kpis leader-kpis">
      ${kpi({ icon: "users", label: "Students taking part", value: n.participation.withheld ? "Withheld" : `${n.participation.value}%`, base: `${n.participation.numerator} of ${n.participation.denominator} ${n.participation.denominatorLabel}`, caption: "Students in at least one squad this season, out of everyone on the school roll.", tone: 1, withheld: n.participation.withheld })}
      ${kpi({ icon: "layers", label: "Skills shown by students", value: n.coverage.withheld ? "Withheld" : `${n.coverage.value}%`, base: `${n.coverage.numerator} of ${n.coverage.denominator} ${n.coverage.denominatorLabel}`, caption: "Skills at least one student has shown, with approved evidence.", tone: 2 })}
      ${kpi({ icon: "wallet", label: "Spending", value: `AED ${Math.round(n.spend.value ?? 0).toLocaleString("en-GB")}`, base: `of AED ${n.season.budget.toLocaleString("en-GB")} season envelope`, caption: n.spend.awaiting ? `${plural(n.spend.awaiting, "budget line")} waiting for your decision.` : "Spent so far against this season's budget.", tone: 3, href: "#budget" })}
      ${kpi({ icon: "calendar", label: "Competitions in the next 30 days", value: String(n.upcoming.length), base: next ? `Next: ${next.name}, ${fmtShort(next.startsOn)}` : "None coming up", caption: n.upcoming.length ? "Dates, requirements and clashes are on the Competitions page." : "No events in the next 30 days.", tone: 4, href: "#competitions" })}
      ${kpi({ icon: "flag", label: "Students to check on", value: nf.withheld ? "Withheld" : String(nf.value), base: nf.withheld ? `Fewer than ${d.settings.minCell} students, so the number could identify people` : "Open flags", caption: "Progress has stalled, they need more challenge, or attendance has dropped. The list shows who.", tone: 5, href: "#flags", withheld: nf.withheld })}
      ${kpi({ icon: "trend", label: "Compared with last year", value: `${n.trend.prevN} → ${n.trend.curN}`, small: "students", base: `Programme participants, ${n.prev.name} → ${n.season.name}`, caption: growth > 0 ? `${growth} more students than last season.` : growth < 0 ? `${-growth} fewer students than last season.` : "Same as last season.", tone: 6 })}
    </div>
    <div class="cols mt">
      <section class="panel"><div class="panel-head"><h2>Waiting for your decision</h2>${btn("Open budget", { href: "#budget", ic: "arrowRight", sm: true })}</div>
        ${a.spend.length ? h`<ul class="list">${a.spend.map((b) => h`<li><div class="li-main"><strong>${b.description}</strong><span class="li-sub">AED ${b.planned.toLocaleString("en-GB")} · ${b.category.replace("_", " ")}${b.editionId ? ` · ${editionById(d, b.editionId).name}` : ""}</span></div>${tag("Waiting", "warn", "hourglass")}</li>`)}</ul>` : notice("ok", "Nothing is waiting for you", "")}
      </section>
      <section class="panel"><div class="panel-head"><h2>Coming up</h2></div>${upcomingList(c)}</section>
    </div>`;
}

// ------------------------------------------------------------------------------------------ parent
const levelWord = (lang: Lang, lv: number) => t(lang, `levelWords.${lv}` as never);
const fmtD = (lang: Lang, d: string) => (lang === "ar" ? fmtDateAr(d) : fmtDate(d));

export function skillsConfirmed(c: Ctx, studentId: string) {
  return [...earnedEvidence(c.data.awards, studentId).entries()];
}

export function childCard(c: Ctx, s: Student, lang: Lang): Safe {
  const d = c.data;
  const ev = skillsConfirmed(c, s.id);
  const sqs = squadsOfStudent(d, s.id);
  const eds = sqs.map((q) => nextEditionFor(d, q.id, c.today)).filter(Boolean).sort((a, b) => (a!.startsOn < b!.startsOn ? -1 : 1));
  const ed = eds[0];
  const reqs = d.consentRequests.filter((r) => r.studentId === s.id && r.status === "open");
  const recent = [...ev].sort((a, b) => (a[1].on < b[1].on ? 1 : -1)).slice(0, 3);
  const skill = (code: string) => d.skills.find((k) => k.code === code)!;
  return h`<article class="panel portal-card" aria-labelledby="ch-${s.id}">
    <div class="head">${raw(`<span class="avatar lg" aria-hidden="true">${(lang === "ar" && s.nameAr ? s.nameAr.split(" ")[0][0] : s.given[0])}</span>`)}<div><h2 id="ch-${s.id}"><a href="#child-${s.id}">${displayName(s, lang)}</a></h2><p class="muted small">${t(lang, "portal.year", { n: s.year })} · ${sqs.length ? join(sqs.map((q) => h`<bdi>${q.name}</bdi>`), ", ") : "—"}</p></div></div>
    <div><p class="eyebrow">${t(lang, "portal.nextEvent")}</p>
      ${ed ? h`<p><strong>${lang === "ar" ? competitionOf(d, ed).nameAr : ed.name}</strong></p><p class="muted small">${fmtD(lang, ed.startsOn)} · ${lang === "ar" ? `بعد ${daysBetween(c.today, ed.startsOn)} يومًا` : relDays(ed.startsOn, c.today)}</p>` : h`<p class="muted">${t(lang, "portal.noNextEvent")}</p>`}</div>
    <div><p class="eyebrow">${t(lang, "portal.needsReply")}</p>
      ${reqs.length ? h`<ul class="list">${reqs.map((r) => { const e = editionById(d, r.editionId); return h`<li><div class="li-main"><strong>${t(lang, "portal.travelFor", { event: lang === "ar" ? competitionOf(d, e).nameAr : e.name })}</strong><span class="li-sub">${t(lang, "portal.pendingHint")}</span></div>${btn(lang === "ar" ? "الرد" : "Respond", { act: "open-consent", data: { id: r.id }, kind: "primary", sm: true })}</li>`; })}</ul>` : h`<p class="muted">${t(lang, "portal.nothingToReply")}</p>`}</div>
    <div><p class="eyebrow">${t(lang, "portal.recentSkills")}</p><p class="small muted">${t(lang, "portal.skillsCount", { n: ev.length })}</p>
      ${recent.length ? h`<ul class="list mt-s">${recent.map(([code, e]) => { const k = skill(code); return h`<li class="edge d-${k.domain}"><div class="li-main"><strong>${lang === "ar" ? k.parentAr : k.parentEn}</strong><span class="li-sub">${levelWord(lang, e.level)} · ${fmtD(lang, e.on)}</span></div></li>`; })}</ul>` : h`<p class="muted">${t(lang, "portal.noSkills")}</p>`}</div>
    <div class="row">${btn(t(lang, "portal.openChild", { name: lang === "ar" && s.nameAr ? s.nameAr.split(" ")[0] : s.given }), { href: `#child-${s.id}`, ic: "arrowRight", sm: true })}</div>
  </article>`;
}

export function unreadFor(c: Ctx, guardianId: string) {
  return c.data.deliveries.filter((x) => x.guardianId === guardianId && (x.status === "delivered" || x.status === "sent") && !x.openedAt && !x.readInPortal);
}

export function parentHome(c: Ctx): Safe {
  const lang = c.lang;
  const kids = childrenOf(c.data, c.me);
  const unread = c.me.guardianId ? unreadFor(c, c.me.guardianId) : [];
  const ar = lang === "ar";
  return h`
    <section class="hero">
      ${eyebrow(c.me.alsoParent && !ar ? `${t(lang, "portal.title")} · ${c.me.name}` : `${t(lang, "portal.title")} · ${ar ? c.me.nameAr ?? c.me.name : c.me.name}`)}
      <h1>${ar ? hl("أبناؤكم") : h`Your ${hl("children")}`}</h1>
      <p>${t(lang, "portal.intro")}</p>
    </section>
    ${unread.length ? h`<div class="notice info" role="status">${icon("mail", 20)}<div class="nb"><strong>${t(lang, "portal.unread")}: ${unread.length}</strong><a href="#inbox">${t(lang, "portal.seeMessages")}</a></div></div><div class="mt"></div>` : ""}
    ${kids.length ? h`<div class="grid-cards">${kids.map((k) => childCard(c, k, lang))}</div>` : empty(ar ? "لا يوجد أبناء مرتبطون بحسابكم بعد" : "No children are linked to your account yet", ar ? "يُرجى التواصل مع إدارة المدرسة لربط سجل ابنكم." : "Please contact the school office so they can link your child's record.")}`;
}

// ------------------------------------------------------------------------------------------ student
export function studentHome(c: Ctx): Safe {
  const d = c.data;
  const s = d.students.find((x) => x.id === c.me.studentId)!;
  const lang = c.lang;
  const ar = lang === "ar";
  if (!portalOpen(d, s)) {
    return h`<section class="hero">
      ${eyebrow(ar ? "بوابة الطلاب" : "Student portal")}
      <h1>${ar ? t(lang, "student.closed", { year: d.settings.studentPortalMinYear }) : h`The student portal opens in ${hl(`Year ${d.settings.studentPortalMinYear}`)}.`}</h1>
      <p>${t(lang, "student.closedBody")}</p>
    </section>
    <section class="panel"><div class="panel-head"><h2>${ar ? "من تسأل" : "Who to ask"}</h2></div><ul class="list"><li><div class="li-main"><strong>${d.people.filter((p) => p.role === "teacher").map((p) => p.name).join(", ")}</strong><span class="li-sub">${ar ? "معلّمو ومدرّبو البرنامج" : "The programme's teachers and coaches"}</span></div></li><li><div class="li-main"><strong>${d.people.find((p) => p.role === "admin")?.name}</strong><span class="li-sub">${ar ? "مسؤول البرنامج: لمعرفة متى تُفتح بوابتك" : "Programme admin: ask when your portal opens"}</span></div></li></ul><p class="small muted mt-s">${ar ? "لا يزال أولياء الأمور يرون مهاراتك في بوابتهم." : "Your family can still see your skills in the parent portal."}</p></section>
    ${empty(ar ? "البوابة مغلقة حاليًا" : "Nothing to show yet", ar ? "لم يتغيّر شيء في سجلّك. تُفتح هذه الصفحة تلقائيًا عند انتقالك إلى الصف التاسع." : `This page opens by itself when you move up to Year ${d.settings.studentPortalMinYear}. Your coach and your family can already see your skills for you.`)}`;
  }
  const ev = [...earnedEvidence(d.awards, s.id).entries()];
  const rec = competitionRecommendations(d, s, c.today);
  const waiting = d.awards.filter((a) => a.studentId === s.id && a.status === "proposed");
  const skill = (code: string) => d.skills.find((k) => k.code === code)!;
  const byDomain = new Map<string, typeof ev>();
  for (const e of ev) { const k = skill(e[0]); byDomain.set(k.domain, [...(byDomain.get(k.domain) ?? []), e]); }
  return h`
    <section class="hero">
      ${eyebrow(ar ? "بوابة الطلاب" : `Student portal · Year ${s.year}`)}
      <h1>${ar ? hl(t(lang, "student.title")) : h`My ${hl("skills")}`}</h1>
      <p>${t(lang, "student.intro", { name: ar && s.nameAr ? s.nameAr.split(" ")[0] : s.given })}</p>
    </section>
    <div class="cols even">
      <section class="panel"><div class="panel-head"><h2>${t(lang, "student.recommended")}</h2></div>
        ${rec.recommended.length ? h`<ul class="list">${rec.recommended.map((r) => h`<li class="edge d-${competitionOf(d, r.edition).discipline}"><div class="li-main"><strong>${ar ? competitionOf(d, r.edition).nameAr : r.edition.name}</strong><span class="li-sub">${fmtD(lang, r.edition.startsOn)} · ${ar ? `الجاهزية ${r.readiness.percent}%` : `Readiness ${r.readiness.percent}%`}</span></div>${tag(ar ? "جاهز" : "Ready", "ok", "circleCheck")}</li>`)}</ul>` : h`<p class="muted">${t(lang, "student.noReady")}</p>`}
      </section>
      <section class="panel"><div class="panel-head"><h2>${t(lang, "student.almost")}</h2></div>
        ${rec.almost.length ? h`<ul class="list">${rec.almost.map((r) => h`<li><div class="li-main"><strong>${ar ? competitionOf(d, r.edition).nameAr : r.edition.name}</strong><span class="li-sub">${ar ? r.reasonAr : r.reasonEn}</span></div></li>`)}</ul>` : h`<p class="muted">${ar ? "لا توجد مسابقات قريبة بعد. تظهر المسابقات الجديدة هنا عندما يضيفها مدرّبك." : "No competitions are close yet. New ones appear here when your coach adds them."}</p>`}
      </section>
    </div>
    <div class="section-title"><h2>${t(lang, "student.skillsConfirmed")}</h2><span class="tag">${ev.length}</span></div>
    ${[...byDomain.entries()].map(([dom, list]) => h`<section class="panel mt-s"><div class="panel-head"><h3>${domainChip(dom as never, { ar })}</h3></div><ul class="list">${list.sort((a, b) => b[1].level - a[1].level).map(([code, e]) => h`<li class="edge d-${dom}"><div class="li-main"><strong>${ar ? skill(code).parentAr : skill(code).parentEn}</strong><span class="li-sub">${fmtD(lang, e.on)}</span></div>${levelPill(e.level, { ar })}</li>`)}</ul></section>`)}
    <div class="section-title"><h2>${t(lang, "student.selfAssess")}</h2></div>
    <section class="panel"><p class="muted">${t(lang, "student.selfAssessHint")}</p>
      ${waiting.length ? h`<div class="mt"><p class="eyebrow">${t(lang, "student.waiting")}</p><ul class="list">${waiting.map((a) => h`<li class="edge d-${skill(a.skillCode).domain}"><div class="li-main"><strong>${ar ? skill(a.skillCode).parentAr : skill(a.skillCode).parentEn}</strong><span class="li-sub">${a.note ?? ""}</span></div>${levelPill(a.level, { ar })}${tag(ar ? "بانتظار المدرّب" : "Waiting", "warn", "hourglass")}</li>`)}</ul></div>` : ""}
      <div class="mt">${btn(t(lang, "student.selfAssess"), { act: "open-self-assess", kind: "primary", ic: "pencil" })}</div>
    </section>`;
}
void join; void LEVEL_NAMES_AR; void DOMAIN_LABEL_AR; void fullName; void studentHref;
