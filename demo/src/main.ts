/** Boot, router, shell and event wiring for the STEM skills tracker working model. */
import type { Lang, Person } from "./types";
import { syncQueue, decideTravel } from "./logic/writes";
import { clearUndo } from "./store";
import { change, commit, getState, load, nowIso, person, readStudentRecord, reset, sendToOutbox, subscribe, undoLast, flushSave, nextId, unreadOutbox } from "./store";
import { DEMO_TODAY, fmtDate, fmtFull, fmtDateTime } from "./logic/dates";
import { can, canOpenStudent, isStaff, scopedStudents } from "./logic/access";
import { bottomItems, inFamilyView, navFor } from "./nav";
import { SCENARIOS, PHASE_NAME, READY_NOW, scenarioById } from "./scenarios";
import { Safe, esc, h, join, raw } from "./ui/h";
import { btn, empty, notice, tag, wordmark } from "./ui/components";
import { icon } from "./ui/icons";
import { t } from "./ui/i18n";
import { LEVEL_NAMES } from "./logic/readiness";
import { teacherHome, adminHome, leaderHome, studentHome } from "./views/home";
import { parentHome, consentsView, inboxView, preferencesView } from "./views/portal";
import { messageView, deliveryLogView, deliveryLogRows, dl } from "./views/messages";
import { templatesView } from "./views/templates";
import { emergencyView } from "./views/emergency";
import { listFilters, notFoundStudent, studentRows, studentsView } from "./views/students";
import { chosenEdition, studentView, type Tab } from "./views/student";
import { childView, designSystem, placeholder } from "./views/misc";
import { activityRows, activityView, adminActions, adminInput, budgetView, equipmentView, importsView, logFilters, settingsView, usersView } from "./views/admin";
import { clearFiles, reportActions, reportView, reportsView } from "./views/reports";
import { markWelcome, seenWelcome } from "./ui/welcome";
import type { Ctx } from "./views/ctx";
import { attendanceView } from "./views/attendance";
import { recordView } from "./views/record";
import { approveView } from "./views/approve";
import { resultsView } from "./views/results";
import { squadsView, squadView } from "./views/squads";
import { flagsView } from "./views/flags";
import { notesView } from "./views/notes";
import { messagesView } from "./views/messages";
import { competitionsView, competitionView, editionView } from "./views/competitions";
import { teacherActions, teacherInput, portalInput } from "./teacher";

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const app = () => $("#app");

// ------------------------------------------------------------------------------------------ routing
export interface Route { name: string; id?: string; tab?: Tab }
const TAB_IDS = ["skills", "readiness", "next", "history", "goals", "consent"];
export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#/, "");
  if (!raw) return { name: "home" };
  const m = raw.match(/^student-(st-[a-z0-9]+?)(?:-(skills|readiness|next|history|goals|consent))?$/);
  if (m) return { name: "student", id: m[1], tab: (m[2] as Tab) ?? "skills" };
  const mm = raw.match(/^message-(m[a-z0-9]+)$/i);
  if (mm) return { name: "message", id: mm[1] };
  const ch = raw.match(/^child-(st-[a-z0-9]+)$/);
  if (ch) return { name: "child", id: ch[1] };
  if (/^squad-sq-[a-z0-9]+$/i.test(raw)) return { name: "squad", id: raw.slice(6) };
  const cm = raw.match(/^competition-(c-[a-z0-9-]+)$/i);
  if (cm) return { name: "competition", id: cm[1] };
  const rp = raw.match(/^report-([a-z-]+)$/);
  if (rp) return { name: "report", id: rp[1] };
  const em = raw.match(/^edition-(e-[a-z0-9-]+)$/i);
  if (em) return { name: "edition", id: em[1] };
  return { name: raw };
}
const STAFF_ONLY = new Set(["message", "delivery-log", "competition", "edition", "students", "student", "attendance", "record-skills", "approve-skills", "results", "squads", "squad", "flags", "competitions", "skills", "messages", "notes", "templates", "emergency", "reports", "report", "equipment", "budget", "imports", "users", "school-setup", "activity"]);
const PORTAL_ONLY = new Set(["family", "inbox", "preferences", "child", "consents"]);

function ctx(): Ctx {
  const state = getState();
  const me = person();
  const parentish = me.role === "parent" || me.role === "student";
  return { state, data: state.data, me, today: DEMO_TODAY, lang: parentish || me.alsoParent ? state.ui.lang : "en" };
}

let lastStudentRead: string | null = null;
let firstRender = true;

function homeView(c: Ctx): Safe {
  switch (c.me.role) {
    case "teacher": return teacherHome(c);
    case "admin": return adminHome(c);
    case "leader": return leaderHome(c);
    case "parent": return parentHome(c);
    case "student": return studentHome(c);
  }
}

function renderView(c: Ctx, r: Route): { html: Safe; route: Route } {
  const me = c.me;
  const portalUser = me.role === "parent" || me.role === "student";
  if (portalUser && STAFF_ONLY.has(r.name)) r = { name: "home" };
  if (!portalUser && !me.alsoParent && PORTAL_ONLY.has(r.name)) r = { name: "home" };
  if (me.role === "student" && PORTAL_ONLY.has(r.name)) r = { name: "home" };
  switch (r.name) {
    case "home": return { html: homeView(c), route: r };
    case "family": return { html: parentHome(c), route: r };
    case "students": return { html: studentsView(c), route: r };
    case "student": {
      if (!canOpenStudent(c.data, me, r.id!)) { lastStudentRead = null; return { html: notFoundStudent(c), route: r }; }
      if (lastStudentRead !== r.id) { readStudentRecord(c.state, me, r.id!); lastStudentRead = r.id!; flushSave(); }
      return { html: studentView(c, r.id!, r.tab!), route: r };
    }
    case "child": return { html: childView(c, r.id!), route: r };
    case "activity": return { html: activityView(c), route: r };
    case "design-system": return { html: designSystem(c), route: r };
    case "attendance": return { html: attendanceView(c), route: r };
    case "record-skills": return { html: recordView(c), route: r };
    case "approve-skills": return { html: approveView(c), route: r };
    case "results": return { html: resultsView(c), route: r };
    case "squads": return { html: squadsView(c), route: r };
    case "squad": return { html: squadView(c, r.id!), route: r };
    case "flags": return { html: flagsView(c), route: r };
    case "notes": return { html: notesView(c), route: r };
    case "messages": return { html: messagesView(c), route: r };
    case "message": return { html: messageView(c, r.id!), route: r };
    case "delivery-log": return { html: deliveryLogView(c), route: r };
    case "templates": return { html: templatesView(c), route: r };
    case "emergency": return { html: emergencyView(c), route: r };
    case "consents": return { html: consentsView(c), route: r };
    case "inbox": return { html: inboxView(c), route: r };
    case "preferences": return { html: preferencesView(c), route: r };
    case "competitions": return { html: competitionsView(c), route: r };
    case "competition": return { html: competitionView(c, r.id!), route: r };
    case "edition": return { html: editionView(c, r.id!), route: r };
    case "reports": return { html: reportsView(c), route: r };
    case "report": return { html: reportView(c, r.id!), route: r };
    case "equipment": return { html: equipmentView(c), route: r };
    case "budget": return { html: budgetView(c), route: r };
    case "imports": return { html: can(me, "manage_imports") ? importsView(c) : placeholder(c, "home"), route: r };
    case "users": return { html: usersView(c), route: r };
    case "school-setup": return { html: can(me, "manage_settings") ? settingsView(c) : placeholder(c, "home"), route: r };
    default: return { html: placeholder(c, r.name), route: r };
  }
}

// ------------------------------------------------------------------------------------------ shell
const CHROME = {
  en: { note: "Working model with sample data.", note2: "Everything stays in this browser.", demoDate: "Demo date: Tue 15 Dec 2026.", short: "Sample data · Demo date 15 Dec 2026", scenarios: "Scenarios", outbox: "Outbox", reset: "Reset demo", noSignal: "Simulate no signal", saved: "All changes saved", viewing: "Viewing as", demo: "Demo", info: "About this demo", foot: "Sample data only. Nothing leaves this page.", code: "school code", season: "Season" },
  ar: { note: "نموذج عمل ببيانات تجريبية.", note2: "كل شيء يبقى في هذا المتصفح.", demoDate: "تاريخ العرض: الثلاثاء 15 ديسمبر 2026.", short: "بيانات تجريبية · تاريخ العرض 15 ديسمبر 2026", scenarios: "السيناريوهات", outbox: "صندوق الصادر", reset: "إعادة ضبط العرض", noSignal: "محاكاة انقطاع الإشارة", saved: "تم حفظ كل التغييرات", viewing: "العرض بصفة", demo: "العرض", info: "عن هذا العرض", foot: "بيانات تجريبية فقط. لا شيء يغادر هذه الصفحة.", code: "رمز المدرسة", season: "الموسم" },
};
const ROLE_SHORT: Record<string, string> = { "p-sara": "Teacher", "p-daniel": "Teacher", "p-priya": "Teacher and parent", "p-omar": "Programme admin", "p-mariam": "School leader", "p-falasi": "Parent", "p-aarav": "Student, Year 10", "p-leen": "Student, Year 8" };

function coachHtml(s: ReturnType<typeof getState>): Safe | string {
  const scn = s.ui.scenario ? scenarioById(s.ui.scenario) : undefined;
  if (!scn || s.ui.scenarioDismissed) return "";
  const step = Math.min(s.ui.step ?? 0, scn.steps.length - 1);
  return h`<div class="coach gutter${s.ui.coachOpen ? " open" : ""}" role="region" aria-label="Scenario ${scn.id}"><div class="wrap coach-in">
    <button type="button" class="coach-toggle" data-act="coach-toggle" aria-expanded="${!!s.ui.coachOpen}"><span class="cid">${scn.id}</span><span class="cstep">Step ${step + 1} of ${scn.steps.length}</span>${icon("chevron", 16)}</button>
    <div class="coach-body"><strong class="ctitle">${scn.title}</strong><ol aria-label="Steps">${scn.steps.map((st, i) => h`<li${i === step ? raw(' aria-current="step"') : ""}><b>${i + 1}</b> ${st}</li>`)}</ol>
    <span class="row">${btn("Next step", { act: "scn-step", ic: "arrowRight", sm: true })}${btn("Done", { act: "scn-done", ic: "check", kind: "primary", sm: true })}${btn("Next scenario", { act: "scn-next", ic: "arrowRight", sm: true })}${btn("Close", { act: "scn-close", sm: true, ic: "x" })}</span></div></div></div>`;
}

function shell(c: Ctx, r: Route, view: Safe): string {
  const s = c.state, me = c.me, d = c.data;
  const lang = c.lang;
  const portalMode = me.role === "parent" || me.role === "student" || inFamilyView(me, r.name);
  const rtl = portalMode && lang === "ar";
  const L = CHROME[rtl ? "ar" : "en"];
  const groups = navFor(me, d, r.name, lang, c.today);
  const bottom = bottomItems(groups);
  const isCur = (it: { route: string; matches?: string[] }) => it.route === r.name || !!it.matches?.includes(r.name) || (r.name === "student" && it.route === "students") || (r.name === "squad" && it.route === "squads") || (r.name === "report" && it.route === "reports") || ((r.name === "competition" || r.name === "edition") && it.route === "competitions");
  const pill = (it: { route: string; label: string; icon: never; count?: number; matches?: string[] }) => raw(`<a class="pill" href="#${it.route}"${isCur(it) ? ' aria-current="page"' : ""}>${icon(it.icon, 17).v}<span>${esc(it.label)}</span>${it.count ? `<span class="count" aria-label="${it.count} waiting">${it.count}</span>` : ""}</a>`);
  const nav = groups.filter((g) => g.items.length).map((g) => h`<div class="nav-group" role="group" ${g.label ? raw(`aria-label="${esc(g.label)}"`) : ""}>${g.label ? h`<span class="nl" aria-hidden="true">${g.label}</span>` : ""}<div class="pills">${g.items.map((it) => pill(it as never))}</div></div>`);
  const narrow = window.innerWidth < 600;
  const personOpts = d.people.map((p) => `<option value="${p.id}"${p.id === me.id ? " selected" : ""}>${esc(narrow ? p.name.replace(/^Dr /, "").split(" ")[0] : p.name)} · ${esc(narrow ? (ROLE_SHORT[p.id] ?? p.roleLabel).split(/[ ,]/)[0] : (ROLE_SHORT[p.id] ?? p.roleLabel))}</option>`).join("");
  const unread = unreadOutbox(s);
  const waiting = s.queue.length;
  const offline = s.ui.noSignal;
  const status = offline ? (waiting ? `Saved on this device — ${waiting} waiting to sync` : "No signal: saving on this device") : L.saved;
  const sizeCh = bottom.items;
  const showBottom = sizeCh.length > 1 || bottom.menu;
  return `
  <div class="chrome" ${rtl ? 'dir="rtl" lang="ar"' : ""}>
  <div class="demobar gutter"><div class="wrap"><span class="demo-long"><strong>${L.note}</strong> ${L.note2} ${L.demoDate}</span><span class="demo-short">${L.short}</span><button type="button" class="btn ghost sm demo-i" data-act="demo-info" aria-label="${L.info}">${icon("info", 16).v}</button>
    <span class="demo-tools"><label class="switch"><input type="checkbox" id="nosignal" ${offline ? "checked" : ""}><span>${L.noSignal}</span></label><span class="sync-pill${offline ? " off" : ""}" role="status" id="sync-pill">${icon(offline ? "cloudOff" : "cloud", 15).v}${esc(status)}${offline && waiting ? ` <button type="button" class="linkish" data-act="sync-now">Sync now</button>` : ""}</span></span></div></div>
  <header class="top gutter"><div class="wrap top-in">
    ${wordmark(rtl ? d.school.nameAr.replace(" (تجريبية)", "") : d.school.name.replace(" (demo)", "")).v}
    <div class="top-tools">
      <div class="who"><label for="who">${L.viewing}</label><select id="who" dir="ltr">${personOpts}</select></div>
      ${portalMode ? `<div class="chips" role="group" aria-label="Language"><button type="button" class="chip plain" data-act="lang" data-lang="en" aria-pressed="${lang === "en"}" lang="en">English</button><button type="button" class="chip plain" data-act="lang" data-lang="ar" aria-pressed="${lang === "ar"}" lang="ar">العربية</button></div>` : ""}
      <span class="desk-tools">${btn(L.scenarios, { act: "open-scenarios", ic: "list", id: "btn-scenarios" }).v}
      <button type="button" class="btn" data-act="open-outbox" id="btn-outbox">${icon("mail", 16).v}<span>${L.outbox}</span>${unread ? `<span class="count" aria-label="${unread} unread">${unread}</span>` : ""}</button>
      ${btn(L.reset, { act: "ask-reset", ic: "reset", id: "btn-reset" }).v}</span>
      <button type="button" class="btn phone-demo" data-act="open-demo" id="btn-demo">${icon("list", 16).v}<span>${L.demo}</span></button>
    </div></div></header>
  ${offline ? `<div class="offline-banner gutter" role="status"><div class="wrap">You are offline. Capture still works: changes are kept on this device and sync when the signal is back.</div></div>` : ""}
  ${coachHtml(s) instanceof Safe ? (coachHtml(s) as Safe).v : coachHtml(s)}
  </div>
  <div class="app-body gutter" ${rtl ? 'dir="rtl" lang="ar"' : ""}><div class="wrap layout">
    <nav class="nav" aria-label="Main"><div class="nav-groups">${join(nav).v}</div></nav>
    <div class="col">${portalMode ? `<div class="chips lang-row" role="group" aria-label="Language" style="margin-bottom:12px"><button type="button" class="chip plain" data-act="lang" data-lang="en" aria-pressed="${lang === "en"}" lang="en">English</button><button type="button" class="chip plain" data-act="lang" data-lang="ar" aria-pressed="${lang === "ar"}" lang="ar">العربية</button></div>` : ""}<main id="view" class="app-main" tabindex="-1">${view.v}</main>
    <footer class="foot">${esc(rtl ? d.school.nameAr : d.school.name)} · ${L.code} ${esc(d.school.code)} · ${L.season} ${esc(d.seasons[d.seasons.length - 1].name)} · ${L.foot}</footer></div></div>
    ${showBottom ? "" : '<style>@media (max-width:860px){.app-main{padding-bottom:24px!important}}</style>'}
    <nav class="bottombar" aria-label="Quick links"${showBottom ? "" : " hidden"}><ul>${sizeCh.map((it) => `<li><a href="#${it.route}"${isCur(it) ? ' aria-current="page"' : ""}>${icon(it.icon, 22).v}<span>${esc(shortLabel(it.label))}</span>${it.count ? `<span class="count" aria-label="${it.count} waiting">${it.count}</span>` : ""}</a></li>`).join("")}${bottom.menu ? `<li><button type="button" data-act="open-menu" aria-haspopup="dialog">${icon("menu", 22).v}<span>${esc(t(lang, "nav.menu"))}</span></button></li>` : ""}</ul></nav>
  </div>`;
}
const SHORT: Record<string, string> = { "Take attendance": "Attendance", "Record skills": "Skills", "Approve skills": "Approve", "Competition results": "Results", "Students to check on": "To check", "Parent messages": "Messages", "Progress notes": "Notes", "Message templates": "Templates", "Emergency message": "Emergency", "School settings": "Settings", "Users and roles": "Users", "Import students": "Import", "Activity log": "Activity", "Contact preferences": "Preferences", "Parent view": "Family" };
const shortLabel = (l: string) => { const x = SHORT[l] ?? l; return x.charAt(0).toUpperCase() + x.slice(1); };

export function render(o: { top?: boolean } = {}) {
  const c = ctx();
  let r = parseRoute(location.hash);
  const active = document.activeElement as HTMLElement | null;
  const fid = active?.dataset?.fid ?? (active && active.id ? "#" + active.id : "");
  const sel = active && "selectionStart" in active ? (active as HTMLInputElement).selectionStart : null;
  const out = renderView(c, r);
  r = out.route;
  if (r.name !== "student") lastStudentRead = null;
  app().innerHTML = shell(c, r, out.html);
  document.documentElement.lang = "en";
  if (o.top && !firstRender) window.scrollTo(0, 0);
  firstRender = false;
  if (fid) {
    const el = (fid.startsWith("#") ? document.querySelector(fid) : document.querySelector(`[data-fid="${CSS.escape(fid)}"]`)) as HTMLElement | null;
    if (el) { el.focus({ preventScroll: true }); if (sel !== null && "setSelectionRange" in el) try { (el as HTMLInputElement).setSelectionRange(sel, sel); } catch { /* not a text field */ } }
  }
}

// ------------------------------------------------------------------------------------------ sheets and toast
function openSheet(title: string, body: Safe | string, id?: string) {
  const dlg = $<HTMLDialogElement>("#sheet");
  const c = ctx();
  const rtl = (c.me.role === "parent" || c.me.role === "student") && c.lang === "ar";
  dlg.className = "sheet";
  dlg.innerHTML = `<div ${rtl ? 'dir="rtl" lang="ar"' : ""}><div class="sheet-head"><h2 id="sheet-title">${esc(title)}</h2><button type="button" class="btn" data-act="close-sheet">${icon("x", 16).v}<span>${rtl ? "إغلاق" : "Close"}</span></button></div><div class="sheet-body" ${id ? `id="${id}"` : ""}>${body instanceof Safe ? body.v : body}</div></div>`;
  if (!dlg.open) dlg.showModal();
  if (id === "welcome") { const hd = document.getElementById("sheet-title"); if (hd) { hd.tabIndex = -1; hd.focus({ preventScroll: true }); } }
}
const closeSheet = () => { const dlg = $<HTMLDialogElement>("#sheet"); if (dlg.open) dlg.close(); };

let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** A toast belongs to the person who did the thing. Switching person or scenario step clears it, and its Undo. */
export function clearToast() { clearTimeout(toastTimer); const el = document.getElementById("toast"); if (el) { el.hidden = true; el.innerHTML = ""; } clearUndo(); }
export function toast(msg: string, o: { undo?: boolean } = {}) {
  const el = $("#toast");
  el.innerHTML = `<span>${esc(msg)}</span>${o.undo ? `<button type="button" class="btn" data-act="undo">Undo</button>` : ""}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, o.undo ? 9000 : 4500);
}

function scenariosSheet() {
  const s = getState();
  const groups = ["Teacher", "Programme admin", "School leader", "Parent", "Student"] as const;
  const body = h`<p class="muted">Pick a scenario and Start. It switches to the right person, opens the right page and shows the steps along the top. Ticks are remembered in this browser.</p>
    ${groups.map((g) => h`<section class="scn-group" aria-label="${g}"><h3>${g}</h3>${SCENARIOS.filter((x) => x.group === g).map((x) => h`<div class="scn${s.ui.ticks[x.id] ? " done" : ""}"><span class="sid">${x.id}</span><div class="sb"><strong>${x.title}</strong><span>${x.blurb}</span><span class="row mt-s">${tag(`${x.steps.length} steps`, "outline", "list")}${s.ui.ticks[x.id] ? tag("Done", "ok", "check") : ""}</span></div>${btn("Start", { act: "start-scn", data: { id: x.id }, kind: "primary", ic: "play", sm: true })}</div>`)}</section>`)}`;
  openSheet("Scenarios", body);
}

const WALKS: { id: string; title: string; time: string; line: string }[] = [
  { id: "T1", title: "A teacher", time: "About 3 minutes", line: "Start Sara's day: what needs attention, who is ready for the next event, and why." },
  { id: "L1", title: "The school leader", time: "About 2 minutes", line: "The six numbers, each with its base, and what is held back to protect small groups." },
  { id: "P1", title: "A parent, in Arabic", time: "About 2 minutes", line: "See the portal the way Mariam Al Falasi does: right to left, in her language." },
];
function welcomeSheet() {
  markWelcome();
  openSheet("Who do you want to be?", h`<p class="muted">This is a working model of the STEM skills tracker, with sample data for a made-up school. Pick a short walk, or look around yourself. You can open all 31 walks later from Scenarios.</p>
    <ul class="walks">${WALKS.map((w) => h`<li><button type="button" class="walk" data-act="welcome-start" data-id="${w.id}"><span class="walk-t"><strong>${w.title}</strong><span class="tag outline">${w.time}</span></span><span class="small muted">${w.line}</span></button></li>`)}</ul>
    <div class="row mt">${btn("Explore freely", { act: "close-sheet", ic: "arrowRight", id: "welcome-free" })}</div>`, "welcome");
}

function outboxSheet() {
  const s = getState();
  const body = s.outbox.length ? h`<p class="muted">Everything the model would have sent: email, WhatsApp, SMS, portal messages and calendar links. Nothing leaves this page.</p>
    ${s.outbox.map((o) => h`<article class="mail${o.read ? "" : " unread"}"><div class="row between"><strong>${o.subject}</strong>${tag(o.channel, "outline")}</div><p class="small muted">To ${o.to} · ${o.lang === "ar" ? "Arabic" : "English"} · ${fmtDateTime(o.at)} · ${o.status}</p><pre>${o.body}</pre></article>`)}`
    : empty("Nothing sent yet", "When the model sends a message, an email, a WhatsApp or a calendar link, you read it here instead. Release a parent message to see one.");
  openSheet("Outbox", body);
  s.outbox.forEach((o) => (o.read = true));
  commit();
  render();
}

function resetSheet() {
  openSheet("Reset the demo?", h`<p>This puts every student, message and setting back to the starting data and forgets the scenario ticks. It only affects this browser.</p><div class="row">${btn("Reset demo", { act: "do-reset", kind: "danger", ic: "reset" })}${btn("Cancel", { act: "close-sheet" })}</div>`);
}

function menuSheet() {
  const c = ctx();
  const groups = navFor(c.me, c.data, parseRoute(location.hash).name, c.lang, c.today);
  openSheet(t(c.lang, "nav.menu"), h`${groups.map((g) => h`<section>${g.label ? h`<h3 class="eyebrow">${g.label}</h3>` : ""}<div class="pills" style="flex-direction:column;align-items:stretch">${g.items.map((it) => raw(`<a class="pill" data-act="nav-close" href="#${it.route}">${icon(it.icon, 18).v}<span>${esc(it.label)}</span>${it.count ? `<span class="count">${it.count}</span>` : ""}</a>`))}</div></section>`)}
    <div class="row"><button type="button" class="btn" data-act="open-scenarios">${icon("list", 16).v}<span>Scenarios</span></button><button type="button" class="btn" data-act="open-outbox">${icon("mail", 16).v}<span>Outbox</span></button><button type="button" class="btn" data-act="ask-reset">${icon("reset", 16).v}<span>Reset demo</span></button></div>`);
}

function consentSheet(requestId: string) {
  const c = ctx();
  const s = getState();
  const req = c.data.consentRequests.find((x) => x.id === requestId);
  if (!req) return;
  const ed = c.data.editions.find((e) => e.id === req.editionId)!;
  const kid = c.data.students.find((x) => x.id === req.studentId)!;
  const comp = c.data.competitions.find((x) => x.id === ed.competitionId)!;
  const ar = c.lang === "ar";
  const text = ar ? "أوافق على سفر طفلي برفقة طاقم المدرسة من وإلى الفعالية المحددة، باستخدام وسيلة نقل ترتّبها المدرسة." : "I agree that my child may travel with school staff to and from the named event, using transport arranged by the school.";
  openSheet(ar ? "السفر إلى فعالية" : "Travel to an event", h`<div class="notice info">${icon("plane", 20)}<div class="nb"><strong>${ar ? comp.nameAr : ed.name}</strong>${ar ? kid.nameAr : `${kid.given} ${kid.family}`} · ${ar ? "" : fmtDate(ed.startsOn)} · ${ed.venue}</div></div><p>${text}</p>
    <div class="row">${btn(ar ? "منح الموافقة" : "Give consent", { act: "consent-yes", data: { id: requestId }, kind: "primary", ic: "check" })}${btn(ar ? "رفض" : "Decline", { act: "consent-no", data: { id: requestId }, ic: "x" })}</div>`);
  void s;
}

function selfAssessSheet() {
  const c = ctx();
  const ar = c.lang === "ar";
  const stu = c.data.students.find((x) => x.id === c.me.studentId)!;
  const help = ["Starting to show it, with help", "Shows it with some support", "Does it confidently on their own", "Does it at a high level and can help others"];
  const groups = [...new Set(c.data.skills.map((k) => k.domain))].map((dom) => `<optgroup label="${esc(dom)}">${c.data.skills.filter((k) => k.domain === dom && (k.typicalYear ?? 1) <= stu.year + 2).map((k) => `<option value="${k.code}">${esc(ar ? k.parentAr : k.parentEn)}</option>`).join("")}</optgroup>`).join("");
  openSheet(t(c.lang, "student.selfAssess"), h`<p class="muted">${t(c.lang, "student.selfAssessHint")}</p>
    <form id="self-form" class="stack-v" onsubmit="return false">
      <div class="field"><label for="sa-skill">${ar ? "المهارة" : "Which skill?"}</label><select id="sa-skill" required>${raw(groups)}</select></div>
      <fieldset><legend>${ar ? "إلى أي مدى؟" : "How well can you do it?"}</legend><div class="stack-v" style="gap:8px">${[1, 2, 3, 4].map((l) => raw(`<label class="opt"><input type="radio" name="sa-level" value="${l}"${l === 3 ? " checked" : ""}><span><strong>${esc(ar ? ["ناشئ", "متطور", "متمكّن", "متقدّم"][l - 1] : LEVEL_NAMES[l])}</strong><br><span class="muted">${esc(ar ? ["أبدأ بإظهارها، مع مساعدة", "أُظهرها مع بعض الدعم", "أفعلها بثقة وبمفردي", "أفعلها بمستوى عالٍ وأستطيع مساعدة الآخرين"][l - 1] : help[l - 1])}</span></span></label>`))}</div></fieldset>
      <div class="field"><label for="sa-note">${ar ? "الدليل: ما الذي فعلته؟" : "Evidence: what did you do?"}</label><textarea id="sa-note" placeholder="${ar ? "مثال: أصلحت قراءة المستشعر دون مساعدة" : "e.g. I fixed the sensor reading without help"}"></textarea></div>
      <p class="small" role="alert" id="sa-msg"></p><div class="row">${btn(ar ? "إرسال إلى المدرّب" : "Send to my coach", { act: "self-save", kind: "primary", ic: "check" })}${btn(ar ? "إلغاء" : "Cancel", { act: "close-sheet" })}</div></form>`);
}

// ------------------------------------------------------------------------------------------ actions
function setPersona(id: string, hash = "home") {
  clearToast();
  const s = getState();
  const p = s.data.people.find((x) => x.id === id)!;
  s.ui.personId = id;
  if (p.role === "parent" || p.role === "student") s.ui.lang = p.lang;
  else if (p.alsoParent) s.ui.lang = "en";
  commit();
  if (location.hash === `#${hash}`) render(); else location.hash = hash;
}

function startScenario(id: string) {
  clearToast();
  const sc = scenarioById(id)!;
  const s = getState();
  s.ui.scenario = id;
  s.ui.step = 0;
  s.ui.scenarioDismissed = false;
  closeSheet();
  setPersona(sc.persona, sc.route);
}

function demoSheet() {
  const s = getState();
  const unread = unreadOutbox(s);
  openSheet("Demo tools", h`<div class="stack-v">
    <button type="button" class="btn" data-act="open-scenarios">${icon("list", 16)}<span>Scenarios</span></button>
    <button type="button" class="btn" data-act="open-outbox">${icon("mail", 16)}<span>Outbox</span>${unread ? h`<span class="count">${unread}</span>` : ""}</button>
    <label class="switch" style="min-height:44px"><input type="checkbox" id="nosignal2" ${s.ui.noSignal ? raw("checked") : ""}><span>Simulate no signal${s.queue.length ? ` (${s.queue.length} waiting to sync)` : ""}</span></label>
    ${s.queue.length && !s.ui.noSignal ? btn("Sync now", { act: "sync-now", ic: "cloud" }) : ""}
    <button type="button" class="btn" data-act="ask-reset">${icon("reset", 16)}<span>Reset demo</span></button>
    <p class="small"><strong>Viewing as ${esc(person().name)}</strong>, ${esc(ROLE_SHORT[person().id] ?? person().roleLabel)}.</p>
    <p class="small muted">${s.ui.noSignal ? "No signal: saving on this device." : "All changes saved."} Everything stays in this browser.</p></div>`);
}

const actions: Record<string, (el: HTMLElement) => void> = {
  "open-demo": demoSheet,
  "welcome-start": (el) => startScenario(el.dataset.id!),
  "demo-info": () => openSheet("About this demo", h`<p><strong>Working model with sample data.</strong> Everything stays in this browser.</p><p>Demo date: Tue 15 Dec 2026. A fictional school, Falcon Heights Academy. Messages are shown in the Outbox instead of being sent. Reset demo puts everything back.</p>`),
  "coach-toggle": () => { const s = getState(); s.ui.coachOpen = !s.ui.coachOpen; commit(); render(); },
  "scn-step": () => { clearToast(); const s = getState(); const sc = s.ui.scenario ? scenarioById(s.ui.scenario) : undefined; if (sc) s.ui.step = Math.min((s.ui.step ?? 0) + 1, sc.steps.length - 1); commit(); render(); },
  "sync-now": () => { const r = syncQueue(getState()); commit(); closeSheet(); render(); toast(r.applied ? `Synced ${r.applied} change${r.applied === 1 ? "" : "s"}, in the order they were saved.` : "Nothing was waiting."); },
  "close-sheet": closeSheet,
  "open-scenarios": scenariosSheet,
  "open-outbox": outboxSheet,
  "open-menu": menuSheet,
  "ask-reset": resetSheet,
  "nav-close": closeSheet,
  "do-reset": () => { closeSheet(); reset(); clearFiles(); lastStudentRead = null; for (const k of Object.keys(chosenEdition)) delete chosenEdition[k]; location.hash = "#home"; render(); toast("The demo is back to its starting data."); },
  undo: () => { const l = undoLast(); $("#toast").hidden = true; render(); if (l) toast(`Undone: ${l}`); else toast("There is nothing of yours to undo."); },
  lang: (el) => { getState().ui.lang = el.dataset.lang as Lang; commit(); render(); },
  "start-scn": (el) => startScenario(el.dataset.id!),
  "scn-done": () => { clearToast(); const s = getState(); if (s.ui.scenario) s.ui.ticks[s.ui.scenario] = true; s.ui.scenario = undefined; commit(); render(); toast("Scenario marked as done."); },
  "scn-close": () => { const s = getState(); s.ui.scenario = undefined; commit(); render(); },
  "scn-next": () => { clearToast(); const s = getState(); const i = SCENARIOS.findIndex((x) => x.id === s.ui.scenario); if (s.ui.scenario) s.ui.ticks[s.ui.scenario] = true; const nx = SCENARIOS[(i + 1) % SCENARIOS.length]; startScenario(nx.id); },
  "pick-edition": (el) => { chosenEdition[el.dataset.student!] = el.dataset.edition!; render(); const b = document.querySelector(`[data-act="pick-edition"][data-edition="${el.dataset.edition}"]`) as HTMLElement | null; b?.focus(); },
  "open-consent": (el) => consentSheet(el.dataset.id!),
  "consent-yes": (el) => decideConsent(el.dataset.id!, true),
  "consent-no": (el) => decideConsent(el.dataset.id!, false),
  "open-self-assess": selfAssessSheet,
  "self-save": saveSelfAssessment,
  "ds-sheet": () => openSheet("A side sheet", h`<p>Forms open in a sheet: at the side on a laptop, from the bottom on a phone. It traps focus, closes with Escape and returns focus to the button that opened it.</p><div class="row">${btn("Close", { act: "close-sheet" })}</div>`),
  "ds-toast": () => toast("Saved. You can undo this for a few seconds.", { undo: true }),
};

const deps = { render: (o?: { top?: boolean }) => render(o), toast: (m: string, o?: { undo?: boolean }) => toast(m, o), openSheet: (t: string, b: Safe | string) => openSheet(t, b), closeSheet: () => closeSheet(), ctx: () => ctx() };
Object.assign(actions, teacherActions(deps), adminActions(deps), reportActions(deps));

function decideConsent(id: string, yes: boolean) {
  const s = getState();
  const me = person();
  const req = s.data.consentRequests.find((x) => x.id === id);
  if (!req) return;
  const kid = s.data.students.find((x) => x.id === req.studentId)!;
  const ed = s.data.editions.find((x) => x.id === req.editionId)!;
  change(s, me, yes ? "Gave travel consent" : "Declined travel consent", `${kid.given} ${kid.family}`, () => decideTravel(s, me, id, yes, nowIso()), ed.name);
  commit();
  closeSheet();
  render();
  const ar = ctx().lang === "ar";
  toast(yes ? (ar ? "شكرًا لكم. تم إبلاغ المدرسة." : "Thank you. The school has been told, and the teacher can see it.") : ar ? "تم تسجيل ردّكم." : "Your reply is recorded.", { undo: true });
}

function saveSelfAssessment() {
  const s = getState();
  const me = person();
  const stu = s.data.students.find((x) => x.id === me.studentId)!;
  const code = ($("#sa-skill") as HTMLSelectElement).value;
  const level = Number((document.querySelector('input[name="sa-level"]:checked') as HTMLInputElement)?.value ?? 3) as 1 | 2 | 3 | 4;
  const note = ($("#sa-note") as HTMLTextAreaElement).value.trim();
  if (!note) { const m = document.getElementById("sa-msg"); if (m) m.textContent = ctx().lang === "ar" ? "اكتب ما فعلته دليلًا على المهارة." : "Write what you did as evidence."; return; }
  const sk = s.data.skills.find((k) => k.code === code)!;
  change(s, me, "Suggested a skill", `${stu.given} ${stu.family}`, () => {
    s.data.awards.push({ id: nextId("aw"), studentId: stu.id, skillCode: code, level, on: DEMO_TODAY, source: "self", status: "proposed", proposedBy: me.id, note: note || undefined });
  }, `${sk.parentEn}, level ${level}`);
  commit(); closeSheet(); render();
  toast(ctx().lang === "ar" ? "تم الحفظ. سيؤكّده مدرّبك قبل احتسابه." : "Saved. Your coach confirms it before it counts.", { undo: true });
}

// ------------------------------------------------------------------------------------------ events
function wire() {
  document.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (el && actions[el.dataset.act!]) { e.preventDefault(); actions[el.dataset.act!](el); return; }
    const dlg = $<HTMLDialogElement>("#sheet");
    if (e.target === dlg) closeSheet();
    const a = (e.target as HTMLElement).closest("a");
    if (a && dlg.open && a.getAttribute("href")?.startsWith("#")) closeSheet();
  });
  document.addEventListener("change", (e) => {
    const el = e.target as HTMLElement;
    if ((el as HTMLElement).dataset?.input && adminInput(el as HTMLInputElement, deps, (el as HTMLElement).dataset.input!, true)) return;
    if ((el as HTMLElement).dataset?.input === "pref") { portalInput(el as HTMLInputElement, deps); return; }
    if ((el as HTMLElement).dataset?.input === "reqedit") { teacherInput(el as HTMLInputElement, deps, "reqedit", true); return; }
    if (el.id === "who") { const id = (el as HTMLSelectElement).value; setPersona(id); return; }
    if (el.id === "nosignal" || el.id === "nosignal2") {
      const st = getState(); const on = (el as HTMLInputElement).checked; st.ui.noSignal = on;
      if (!on && st.queue.length) { const r = syncQueue(st); toast(`Signal is back. Synced ${r.applied} change${r.applied === 1 ? "" : "s"}, in order.`); }
      commit(); render(); (document.getElementById(el.id) as HTMLInputElement | null)?.focus();
    }
  });
  document.addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const kind = el.dataset?.input;
    if (!kind) return;
    const c = ctx();
    if (adminInput(el, deps, kind, false)) return;
    if (teacherInput(el, deps, kind, false)) return;
    if (kind === "students") { (listFilters as Record<string, string>)[el.dataset.key!] = el.value; $("#student-rows").innerHTML = studentRows(c).v; }
    if (kind === "dlog") { (dl() as Record<string, string>)[el.dataset.key!] = el.value; $("#dl-rows").innerHTML = deliveryLogRows(c).v; return; }
    if (kind === "log") { (logFilters as Record<string, string>)[el.dataset.key!] = el.value; $("#log-rows").innerHTML = activityRows(c).v; }
  });
  document.addEventListener("rerender", () => render());
  window.addEventListener("hashchange", () => { render({ top: true }); const v = document.getElementById("view"); v?.focus({ preventScroll: true }); });
  let wasNarrow = window.innerWidth < 600;
  window.addEventListener("resize", () => { const n = window.innerWidth < 600; if (n !== wasNarrow) { wasNarrow = n; render(); } });
  window.addEventListener("pagehide", flushSave);
  window.addEventListener("beforeunload", flushSave);
  subscribe(() => {});
}

function boot() {
  load();
  wire();
  render();
  if (!seenWelcome() && !/^#.+/.test(location.hash)) welcomeSheet();
  void isStaff; void scopedStudents; void notice; void empty; void LEVEL_NAMES;
}
boot();
export type { Person };
