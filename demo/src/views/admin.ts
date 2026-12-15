/** Admin and leader screens: import, equipment, budget, users and roles, settings, activity log, subject access export. */
import type { Asset, BudgetLine, Role } from "../types";
import { Safe, esc, h, raw } from "../ui/h";
import { btn, empty, eyebrow, hl, kpi, notice, table, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { form } from "../ui/forms";
import { can } from "../logic/access";
import { Namer } from "../logic/consent";
import { fmtDate, fmtDateTime, daysBetween } from "../logic/dates";
import { change, commit, getState, nowIso } from "../store";
import { toCsv, saveFile, saveMessage } from "../ui/download";
import { AREAS, CATEGORY_LABEL, FIELDS, FIELD_LABEL, SETTING_DEFS, applyImport, areaOf, autoMap, budgetSummary, buildSar, changeRole, changeSetting, clashFor, declineKit, decideLine, dryRun, editContact, equipmentFlags, isOut, issueKit, parseFile, proposeLine, returnLoan, sampleCsv, settingValue, type Field } from "../logic/admin";
import { files, type ReportFile } from "./reports";
import type { Ctx } from "./ctx";
import { plural } from "./ctx";
import { fullName } from "../logic/summary";
import type { Deps } from "../teacher";

const money = (n: number) => `AED ${Math.round(n).toLocaleString("en-GB")}`;
const head = (eb: string, title: string, rest: string, lead: string) => h`<header class="page-head">${eyebrow(eb)}<h1>${hl(title)}${rest ? ` ${rest}` : ""}</h1><p>${lead}</p></header>`;

// ================================================================== import (A3)
export const imp = { csv: "", name: "", map: [] as (Field | "")[], done: null as null | { added: number; updated: number; guardians: number; left: number; skipped: number } };
const REQUIRED: Field[] = ["school_id", "given_name", "family_name", "year_group"];

export function importsView(c: Ctx): Safe {
  const parsed = imp.csv ? parseFile(imp.csv) : null;
  const missing = parsed ? REQUIRED.filter((f) => !imp.map.includes(f)) : [];
  const res = parsed && !missing.length ? dryRun(c.data, parsed.rows, imp.map) : null;
  const nm = (s: { given: string; family: string }) => `${s.given} ${s.family}`;
  const list = (title: string, items: string[]) => items.length ? h`<details class="mt-s"><summary>${title} (${items.length})</summary><ul class="plain-list">${items.slice(0, 40).map((i) => h`<li>${i}</li>`)}</ul>${items.length > 40 ? h`<p class="small muted">And ${items.length - 40} more.</p>` : ""}</details>` : "";
  return h`${head("School setup", "Import", "students", "Bring in the school's student list from a CSV. Students are matched on school ID, never on name, so two students with the same name are never merged. Nothing changes until you press Apply.")}
    ${imp.done ? notice("ok", "Import applied", h`${imp.done.added} new, ${imp.done.updated} updated, ${imp.done.guardians} guardian changes, ${imp.done.left} leavers. ${imp.done.skipped} rows were skipped because of errors. It is written to the <a href="#activity">Activity log</a>.`) : ""}
    <section class="panel"><div class="panel-head"><h2>1. Choose a file</h2>${parsed ? tag(`${imp.name}: ${plural(parsed.rows.length, "row")}`, "outline", "file") : ""}</div>
      <div class="row">${btn("Use the sample file", { act: "imp-sample", ic: "play", kind: "primary", id: "imp-sample" })}${btn("Download the sample file", { act: "imp-dl-sample", ic: "download", id: "imp-dl" })}<div class="field"><label for="imp-file">Or choose a CSV from this computer</label><input id="imp-file" type="file" accept=".csv,text/csv" data-input="impfile"></div></div>
      <p class="small muted mt-s">The sample is this school's roll with a few changes and three deliberate mistakes, so you can see how errors are reported.</p></section>
    ${parsed ? h`<section class="panel mt"><div class="panel-head"><h2>2. Check the columns</h2>${missing.length ? tag("Needs your help", "warn", "alert") : tag("All required columns found", "ok", "circleCheck")}</div>
      ${missing.length ? notice("warn", `We could not tell which column is ${missing.map((m) => FIELD_LABEL[m]).join(", ")}`, "Choose what each column holds. Required: school ID, first name, family name and year group.") : h`<p class="muted">Columns were matched by their names. Change one if it is wrong.</p>`}
      <div class="table-wrap mt-s"><table class="data stack"><thead><tr><th>Column in your file</th><th>First value</th><th>What it holds</th></tr></thead><tbody>${parsed.headers.map((hd, i) => h`<tr><th scope="row" data-label="Column">${hd}</th><td data-label="First value">${parsed.rows[0]?.[i] ?? ""}</td><td data-label="What it holds"><label class="sr-only" for="map-${i}">What column ${hd} holds</label><select id="map-${i}" data-input="impmap" data-idx="${i}">${raw(`<option value="">Not used</option>` + FIELDS.map((f) => `<option value="${f}"${imp.map[i] === f ? " selected" : ""}>${esc(FIELD_LABEL[f])}${REQUIRED.includes(f) ? " (required)" : ""}</option>`).join(""))}</select></td></tr>`)}</tbody></table></div></section>` : ""}
    ${res ? h`<section class="panel mt" id="imp-preview"><div class="panel-head"><h2>3. What would change</h2>${tag("Dry run: nothing saved", "outline", "eye")}</div>
      <div class="kpis">${kpi({ icon: "users", label: "New students", value: String(res.news.length), base: `of ${res.total} rows`, tone: 1 })}${kpi({ icon: "pen", label: "Updated", value: String(res.updated.length), base: "name, year or date of birth", tone: 2 })}${kpi({ icon: "mail", label: "Guardian changes", value: String(res.guardian.length), base: "email, phone or name", tone: 3 })}${kpi({ icon: "history", label: "Leavers", value: String(res.leavers.length), base: "on the roll, not in the file", tone: 4 })}${kpi({ icon: "alert", label: "Rows with errors", value: String(res.errors.length), base: "will be skipped", tone: 5 })}</div>
      ${res.errors.length ? h`<h3 class="mt">Rows with errors</h3><p class="muted">Fix these in your file and import again, or apply now and these rows are skipped.</p>${table({ caption: "Rows with errors", head: [{ label: "Row", num: true }, { label: "School ID" }, { label: "What is wrong" }], rows: res.errors.map((e) => [String(e.row), e.id || "(none)", e.reason.replace(/^Row \d+: /, "").replace(/^./, (m) => m.toUpperCase())]), firstIsHeader: false })}` : notice("ok", "No errors in the file")}
      ${list("New students", res.news.map((r) => `${r.v.given_name} ${r.v.family_name}, Year ${r.v.year_group}, ID ${r.id}`))}
      ${list("Updated students", res.updated.map((u) => `${u.row.v.given_name} ${u.row.v.family_name} (${u.row.id}): ${u.what.join(", ")}`))}
      ${list("Guardian changes", res.guardian.map((u) => `${u.row.v.guardian_name} for ${u.row.v.given_name} ${u.row.v.family_name}: ${u.what.join(", ")}`))}
      ${list("Leavers, marked as left", res.leavers.map((l) => `${nm(l)}, Year ${l.year}`))}
      <div class="row mt">${btn(`Apply: ${plural(res.total - res.errors.length, "row")}`, { act: "imp-apply", kind: "primary", ic: "check", id: "imp-apply" })}${btn("Start again", { act: "imp-clear", ic: "reset" })}</div></section>` : ""}`;
}

// ================================================================== equipment (A5)
export function equipmentView(c: Ctx): Safe {
  const d = c.data, admin = can(c.me, "manage_inventory");
  const flags = equipmentFlags(d, c.today);
  const reqs = d.kitRequests.filter((r) => r.status === "open");
  const out = d.loans.filter((l) => !l.returnedOn);
  const asset = (id: string) => d.assets.find((a) => a.id === id)!;
  const ed = (id?: string) => d.editions.find((e) => e.id === id)?.name ?? "";
  const COND: Record<Asset["condition"], [string, "ok" | "warn" | "bad" | "outline"]> = { new: ["New", "ok"], good: ["Good", "ok"], fair: ["Fair", "warn"], needs_repair: ["Needs repair", "bad"], lost: ["Lost", "bad"], retired: ["Retired", "outline"] };
  return h`${head("Programme", "Equipment", "", "The kit register, what is out on loan, what teachers have asked for, and what needs service or reordering.")}
    <section class="panel"><div class="panel-head"><h2>Needs attention</h2>${tag(String(flags.length), flags.length ? "warn" : "ok")}</div>${flags.length ? h`<ul class="list" id="eq-flags">${flags.map((f) => h`<li><div class="li-main"><strong>${asset(f.assetId).tag}</strong><span class="li-sub">${f.text}</span></div>${tag({ service: "Service", calibration: "Calibration", reorder: "Reorder", repair: "Needs repair", overdue: "Overdue" }[f.kind], f.tone, f.kind === "reorder" ? "package" : "wrench")}</li>`)}</ul>` : empty("Nothing needs attention", "Service dates, reorder levels and repairs are checked each time this page opens.")}</section>
    <section class="panel mt"><div class="panel-head"><h2>Requests from teachers</h2>${tag(String(reqs.length), reqs.length ? "accent" : "outline")}</div>${reqs.length ? h`<ul class="list">${reqs.map((r) => h`<li><div class="li-main"><strong>${ed(r.editionId)}</strong><span class="li-sub">${d.people.find((p) => p.id === r.requestedBy)?.name}, ${fmtDate(r.on)}: ${r.text}</span></div>${admin ? h`<span class="row">${btn("Issue kit", { act: "eq-issue", data: { id: r.id }, ic: "package", kind: "primary", sm: true })}${btn("Decline", { act: "eq-decline", data: { id: r.id }, ic: "x", sm: true })}</span>` : ""}</li>`)}</ul>` : empty("No requests waiting", "When a teacher asks for kit from an event page, it shows here.")}</section>
    <section class="panel mt"><div class="panel-head"><h2>Out on loan</h2>${tag(String(out.length), "outline")}</div>${out.length ? table({ caption: "Out on loan", head: [{ label: "Kit" }, { label: "For" }, { label: "Out since" }, { label: "Due back" }, { label: "" }], rows: out.map((l) => [asset(l.assetId).name, `${ed(l.editionId)}${l.squadId ? `, ${d.squads.find((q) => q.id === l.squadId)?.name}` : ""}`, fmtDate(l.issuedOn), h`${fmtDate(l.dueBackOn)} ${l.dueBackOn < c.today ? tag("Overdue", "bad") : ""}`, admin ? btn("Return", { act: "eq-return", data: { id: l.id }, sm: true, ic: "arrowLeft" }) : ""]) }) : empty("Nothing is out", "Issue kit from a request above.")}</section>
    <section class="panel mt"><div class="panel-head"><h2>Register</h2>${tag(plural(d.assets.length, "item"), "outline")}</div>${table({ caption: "Equipment register", head: [{ label: "Tag" }, { label: "Item" }, { label: "Condition" }, { label: "Where" }, { label: "Service or stock" }], rows: d.assets.map((a) => { const l = isOut(d, a.id); return [a.tag, a.name, tag(COND[a.condition][0], COND[a.condition][1]), l ? `Out: ${ed(l.editionId)}` : "In the store", a.consumable ? `${a.quantity ?? 0} in stock, reorder at ${a.reorderAt ?? "not set"}` : a.serviceDueOn ? `Service ${fmtDate(a.serviceDueOn)}` : a.calibrationDueOn ? `Calibrate ${fmtDate(a.calibrationDueOn)}` : "None due"]; }) })}</section>`;
}

// ================================================================== budget (A6, L2)
export function budgetView(c: Ctx): Safe {
  const d = c.data, se = d.seasons[d.seasons.length - 1], sum = budgetSummary(d, se.id);
  const waiting = d.budget.filter((b) => b.status === "proposed");
  const leader = can(c.me, "approve_spend"), admin = can(c.me, "manage_budget");
  const who = (id: string) => d.people.find((p) => p.id === id)?.name ?? id;
  const ed = (id?: string) => d.editions.find((e) => e.id === id)?.name ?? "";
  const lines = d.budget.filter((b) => b.seasonId === se.id).sort((a, b) => (a.status === "proposed" ? -1 : 0) - (b.status === "proposed" ? -1 : 0));
  const st: Record<BudgetLine["status"], ["warn" | "ok" | "bad", string]> = { proposed: ["warn", "Waiting for the leader"], approved: ["ok", "Approved"], rejected: ["bad", "Rejected"] };
  return h`${head("Programme", "Budget", "", `Season ${se.name}. Spent is money that has gone out. Committed is approved but not yet spent. Waiting lines are not counted until the school leader approves them.`)}
    <div class="kpis">${kpi({ icon: "wallet", label: "Season budget", value: money(sum.total.allocation), base: `${money(Object.values(se.allocations ?? {}).reduce((n, x) => n + x, 0))} allocated to categories`, tone: 1 })}${kpi({ icon: "coins", label: "Spent", value: money(sum.total.spent), base: "paid out", tone: 2 })}${kpi({ icon: "clock", label: "Committed, not yet spent", value: money(sum.total.committed), base: "approved lines", tone: 3 })}${kpi({ icon: "gauge", label: "Remaining", value: money(sum.total.remaining), base: "after spent and committed", tone: 4 })}</div>
    <section class="panel mt"><div class="panel-head"><h2>By category</h2></div>${table({ caption: "Budget by category", head: [{ label: "Category" }, { label: "Allocation", num: true }, { label: "Spent", num: true }, { label: "Committed", num: true }, { label: "Remaining", num: true }, { label: "Waiting", num: true }], rows: sum.rows.map((r) => [CATEGORY_LABEL[r.category], money(r.allocation), money(r.spent), money(r.committed), h`<span class="${r.remaining < 0 ? "neg" : ""}">${money(r.remaining)}${r.remaining < 0 ? " over" : ""}</span>`, r.waiting ? money(r.waiting) : "None"]) })}</section>
    <section class="panel mt" id="waiting"><div class="panel-head"><h2>Waiting for the school leader</h2>${tag(String(waiting.length), waiting.length ? "warn" : "ok")}${admin ? btn("Add a line", { act: "bud-add", ic: "wallet", kind: "primary", sm: true, id: "bud-add" }) : ""}</div>
      ${waiting.length ? h`<ul class="list">${waiting.map((b) => h`<li><div class="li-main"><strong>${b.description}</strong><span class="li-sub">${money(b.planned)} · ${CATEGORY_LABEL[b.category]}${b.editionId ? ` · ${ed(b.editionId)}` : ""} · added by ${who(b.proposedBy)}</span></div>${leader ? h`<span class="row">${btn("Approve", { act: "bud-decide", data: { id: b.id, yes: "1" }, ic: "check", kind: "primary", sm: true })}${btn("Reject", { act: "bud-decide", data: { id: b.id, yes: "0" }, ic: "x", sm: true })}</span>` : tag("Waiting", "warn", "hourglass")}</li>`)}</ul>` : empty("Nothing is waiting", admin ? "Add a line and it waits here for the school leader's decision." : "Every line has been decided.")}</section>
    <section class="panel mt"><div class="panel-head"><h2>All lines this season</h2></div>${table({ caption: "Budget lines", head: [{ label: "Line" }, { label: "Category" }, { label: "Planned", num: true }, { label: "Actual", num: true }, { label: "Status" }, { label: "Decision note" }], rows: lines.map((b) => [b.description, CATEGORY_LABEL[b.category], money(b.planned), b.actual !== undefined ? money(b.actual) : "Not yet spent", tag(st[b.status][1], st[b.status][0]), b.note ?? (b.decidedBy ? `By ${who(b.decidedBy)}` : "")]) })}</section>`;
}

// ================================================================== users and roles, contacts
export const contactQ = { q: "" };
export function contactRows(c: Ctx): Safe {
  const d = c.data, q = contactQ.q.trim().toLowerCase();
  const rows = d.guardians.map((g) => ({ g, kids: d.students.filter((s) => s.guardianIds.includes(g.id)) })).filter((x) => x.kids.length && (!q || `${x.g.name} ${x.g.email} ${x.kids.map(fullName).join(" ")}`.toLowerCase().includes(q)));
  if (!rows.length) return empty("No family matches", "Try part of a name or an email address.");
  return h`<p class="small muted" role="status" aria-live="polite">Showing ${Math.min(rows.length, 30)} of ${rows.length} families.</p>${table({ caption: "Family contacts", head: [{ label: "Guardian" }, { label: "Child" }, { label: "Email" }, { label: "Phone" }, { label: "Contact by" }, { label: "" }], rows: rows.slice(0, 30).map(({ g, kids }) => [g.name, kids.map(fullName).join(", "), g.email, g.phone, `${g.channel === "whatsapp" ? "WhatsApp" : g.channel === "email" ? "Email" : "Portal"}, ${g.lang === "ar" ? "Arabic" : "English"}`, btn("Edit", { act: "ct-edit", data: { id: g.id }, sm: true, ic: "pencil", title: `Edit contact details for ${g.name}` })]) })}`;
}
export function usersView(c: Ctx): Safe {
  const d = c.data, leader = can(c.me, "manage_users");
  const staff = d.people.filter((p) => ["teacher", "admin", "leader"].includes(p.role));
  const others = d.people.filter((p) => !staff.includes(p));
  return h`${head("School setup", "Users", "and roles", leader ? "Who can sign in and what each role may do. Changing a role takes effect at once and is written to the Activity log." : "Who can sign in and what each role may do. Only the school leader can change a role. You can correct family contact details below.")}
    <section class="panel"><div class="panel-head"><h2>Staff</h2></div>${table({ caption: "Staff", head: [{ label: "Person" }, { label: "Role" }, { label: "What they can do" }], rows: staff.map((p) => [h`${p.name}${p.alsoParent ? " " : ""}${p.alsoParent ? tag("Also a parent", "outline") : ""}`, leader && p.id !== c.me.id ? raw(`<label class="sr-only" for="role-${p.id}">Role for ${esc(p.name)}</label><select id="role-${p.id}" data-input="role" data-id="${p.id}">${(["teacher", "admin", "leader"] as Role[]).map((r) => `<option value="${r}"${p.role === r ? " selected" : ""}>${{ teacher: "Teacher", admin: "Programme admin", leader: "School leader" }[r as "teacher"]}</option>`).join("")}</select>`) : p.roleLabel + (p.id === c.me.id ? " (you)" : ""), p.blurb]) })}</section>
    <section class="panel mt"><div class="panel-head"><h2>Parents and students</h2></div>${table({ caption: "Parents and students", head: [{ label: "Person" }, { label: "Role" }, { label: "Language" }], rows: others.map((p) => [p.name, p.roleLabel, p.lang === "ar" ? "Arabic" : "English"]) })}</section>
    <section class="panel mt" id="contacts"><div class="panel-head"><h2>Family contact details</h2></div>${can(c.me, "manage_consent") ? h`<p class="muted">Fix a wrong email or phone number, or the way a family prefers to be reached. Messages use these details straight away.</p><div class="field wide mt-s"><label for="ct-q">Find a family</label><input id="ct-q" type="search" data-input="contacts" data-key="q" value="${contactQ.q}" placeholder="Guardian, child or email" autocomplete="off"></div><div class="mt" id="ct-rows">${contactRows(c)}</div>` : empty("Contact details are kept by the programme admin", "Ask the admin if a family's details need correcting.")}</section>`;
}

// ================================================================== settings (A7)
export const settingErr = { v: "" , key: "" };
export function settingsView(c: Ctx): Safe {
  const st = c.data.settings;
  const recent = c.state.activity.filter((a) => a.action === "Changed a setting").slice(-5).reverse();
  return h`${head("School setup", "School", "settings", "Each setting says what it does. Every change is written to the Activity log with the old and new value.")}
    <section class="panel"><div class="stack-v">${SETTING_DEFS.map((def) => h`<div class="field setting"><label for="set-${def.key}">${def.label} <span class="muted">(${def.unit})</span></label><input id="set-${def.key}" type="number" inputmode="numeric" min="${def.min}" max="${def.max}" step="${def.step}" value="${settingValue(st, def)}" data-input="setting" data-key="${def.key}" aria-describedby="set-${def.key}-d"><p class="hint" id="set-${def.key}-d">${def.what}${def.floorNote ? ` ${def.floorNote}.` : ""}</p>${settingErr.key === def.key ? h`<p class="err" role="alert">${settingErr.v}</p>` : ""}</div>`)}
      <div class="field setting"><span class="lbl" id="qh-l">Quiet hours</span><div class="row" role="group" aria-labelledby="qh-l"><label class="sr-only" for="set-quietStart">Quiet hours start</label><input id="set-quietStart" type="time" value="${st.quietStart}" data-input="setting" data-key="quietStart"><span aria-hidden="true">to</span><label class="sr-only" for="set-quietEnd">Quiet hours end</label><input id="set-quietEnd" type="time" value="${st.quietEnd}" data-input="setting" data-key="quietEnd"></div><p class="hint">Messages are held between these times and sent after, unless a family has set their own quiet hours. Emergency messages are never held.</p>${settingErr.key.startsWith("quiet") ? h`<p class="err" role="alert">${settingErr.v}</p>` : ""}</div></div></section>
    <section class="panel mt"><div class="panel-head"><h2>Recent changes</h2><a class="small" href="#activity">Open the Activity log</a></div>${recent.length ? h`<ul class="list">${recent.map((a) => h`<li><div class="li-main"><strong>${a.subject}</strong><span class="li-sub">${a.detail ?? ""} · ${a.actorName}, ${fmtDateTime(a.at)}</span></div></li>`)}</ul>` : empty("No changes yet", "Change a setting above and it is recorded here.")}</section>`;
}

// ================================================================== activity log
export const logFilters = { q: "", who: "", area: "", from: "", to: "" };
function visible(c: Ctx) {
  const roleOf = (id: string) => c.data.people.find((p) => p.id === id)?.role;
  return c.state.activity.filter((a) => c.me.role === "leader" || a.actorId === c.me.id || roleOf(a.actorId) === "teacher");
}
export function filteredLog(c: Ctx) {
  const f = logFilters, nm = new Namer(c.data), red = (t: string) => (c.me.role === "leader" ? nm.redact(t) : t), q = f.q.trim().toLowerCase();
  return visible(c).slice().reverse().filter((a) => (!f.who || a.actorId === f.who) && (!f.area || areaOf(a.action) === f.area) && (!f.from || a.at.slice(0, 10) >= f.from) && (!f.to || a.at.slice(0, 10) <= f.to) && (!q || `${a.action} ${red(a.subject)} ${red(a.detail ?? "")} ${a.actorName}`.toLowerCase().includes(q))).map((a) => ({ a, subject: red(a.subject), detail: red(a.detail ?? "") }));
}
export const logFilterLabel = () => { const f = logFilters; const parts = [f.who && "one person", f.area, f.from && `from ${f.from}`, f.to && `to ${f.to}`, f.q && `“${f.q}”`].filter(Boolean); return parts.length ? parts.join(", ") : "All entries"; };
export function activityRows(c: Ctx): Safe {
  const rows = filteredLog(c);
  if (!rows.length) return empty("No entries match", "Try a wider date range, another area, or everyone.");
  return h`<p class="small muted" role="status" aria-live="polite">Showing ${Math.min(rows.length, 100)} of ${rows.length} entries, newest first.</p>${table({ caption: "Activity log", head: [{ label: "When" }, { label: "Who" }, { label: "Area" }, { label: "What" }, { label: "About" }], rows: rows.slice(0, 100).map(({ a, subject, detail }) => [fmtDateTime(a.at), a.actorName, areaOf(a.action), a.action, h`${subject}${detail ? h`<span class="muted small" style="display:block">${detail}</span>` : ""}`]), firstIsHeader: false })}`;
}
export function activityView(c: Ctx): Safe {
  const actors = [...new Map(visible(c).map((a) => [a.actorId, a.actorName])).entries()];
  const sel = (id: string, key: string, label: string, opts: [string, string][], cur: string) => h`<div class="field"><label for="${id}">${label}</label><select id="${id}" data-input="log" data-key="${key}">${raw(opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`).join(""))}</select></div>`;
  return h`${head("School setup", "Activity", "log", `Every change, and every time a student's record is opened, with who did it and when. ${c.me.role === "admin" ? "You see your own actions and those of the teachers you work with." : "You see everyone's."}`)}
    <section class="panel"><form class="filters" onsubmit="return false"><div class="field wide"><label for="log-q">Search</label><input id="log-q" type="search" data-input="log" data-key="q" value="${esc(logFilters.q)}" placeholder="e.g. Hamda, released, viewed" autocomplete="off"></div>
      ${sel("log-who", "who", "Person", [["", "Everyone"], ...actors], logFilters.who)}${sel("log-area", "area", "Area", [["", "All areas"], ...AREAS.map((x) => [x, x] as [string, string])], logFilters.area)}
      <div class="field"><label for="log-from">From</label><input id="log-from" type="date" data-input="log" data-key="from" value="${logFilters.from}"></div><div class="field"><label for="log-to">To</label><input id="log-to" type="date" data-input="log" data-key="to" value="${logFilters.to}"></div>
      <div class="field">${btn("Export CSV", { act: "log-export", ic: "download", id: "log-export" })}</div></form></section>
    <div class="mt" id="log-rows">${activityRows(c)}</div>`;
}

// ================================================================== actions
const val = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";
export function adminActions(D: Deps): Record<string, (el: HTMLElement) => void> {
  const { render, toast, openSheet, closeSheet } = D;
  const done = () => { commit(); render(); };
  const addFile = (name: string, reportId: string, title: string, format: string, params: string, data: string | Blob) => { const f: ReportFile = { id: `f${files.length + 1}-${Date.now()}`, name, reportId, title, format, params, at: nowIso(), size: data instanceof Blob ? data.size : new Blob([data]).size, data }; files.push(f); };
  return {
    // ---- import
    "imp-sample": () => { const c = D.ctx(); imp.csv = sampleCsv(c.data); imp.name = "students-sample.csv"; const p = parseFile(imp.csv); imp.map = autoMap(p.headers); imp.done = null; render(); document.getElementById("imp-preview")?.scrollIntoView?.({ block: "nearest" }); },
    "imp-dl-sample": async () => { const c = D.ctx(); const r = await saveFile("students-sample.csv", sampleCsv(c.data)); toast(r === "saved" || r === "fallback" ? "The sample file is downloaded." : saveMessage(r, "")); },
    "imp-clear": () => { imp.csv = ""; imp.name = ""; imp.map = []; render(); },
    "imp-apply": () => {
      const c = D.ctx(), s = getState(); const p = parseFile(imp.csv); const r = dryRun(c.data, p.rows, imp.map);
      let out!: ReturnType<typeof applyImport>;
      change(s, c.me, "Prepared an import", imp.name, () => { out = applyImport(s, c.me, r, imp.name, nowIso()); }, undefined);
      s.activity.pop(); // drop the generic entry; applyImport wrote the one with counts
      imp.done = out; imp.csv = ""; imp.map = []; done(); toast(`Import applied: ${out.added} new, ${out.updated} updated, ${out.left} leavers.`, { undo: true });
    },
    // ---- equipment
    "eq-issue": (el) => {
      const c = D.ctx(), r = c.data.kitRequests.find((x) => x.id === el.dataset.id)!, ed = c.data.editions.find((e) => e.id === r.editionId)!;
      const to = ed.endsOn;
      const opts = c.data.assets.map((a) => ({ a, why: clashFor(c.data, a, c.today, to, ed.id) }));
      openSheet("Issue kit", h`<p><strong>${ed.name}</strong><br><span class="muted">${r.text}</span></p><form onsubmit="return false" class="stack-v"><fieldset><legend>Choose what goes out</legend>${opts.map(({ a, why }) => raw(`<label class="opt${why ? " off" : ""}"><input type="checkbox" name="eq-a" value="${a.id}"${why ? " disabled" : ""}><span><strong>${esc(a.name)}</strong> <span class="muted">${esc(a.tag)}</span>${why ? `<br><span class="small" style="color:var(--bad)">${esc(why)}</span>` : ""}</span></label>`))}</fieldset><p class="small" role="alert" id="eq-msg"></p><div class="row">${btn("Issue", { act: "eq-issue-save", data: { id: r.id }, kind: "primary", ic: "check" })}${btn("Cancel", { act: "close-sheet" })}</div></form>`);
    },
    "eq-issue-save": (el) => {
      const c = D.ctx(), s = getState();
      const ids = [...document.querySelectorAll<HTMLInputElement>('input[name="eq-a"]:checked')].map((i) => i.value);
      if (!ids.length) { const m = document.getElementById("eq-msg"); if (m) m.textContent = "Choose at least one item."; return; }
      let res!: ReturnType<typeof issueKit>;
      change(s, c.me, "Opened kit issue", "", () => { res = issueKit(s, c.me, el.dataset.id!, ids, nowIso()); });
      s.activity.pop();
      if (res.clashes.length) { const m = document.getElementById("eq-msg"); if (m) m.textContent = res.clashes.join(" "); return; }
      closeSheet(); done(); toast(`${plural(res.issued, "item")} issued.`, { undo: true });
    },
    "eq-decline": (el) => { const c = D.ctx(), s = getState(); change(s, c.me, "Opened kit decline", "", () => declineKit(s, c.me, el.dataset.id!, nowIso())); s.activity.pop(); done(); toast("Request declined. The teacher can ask again.", { undo: true }); },
    "eq-return": (el) => {
      const c = D.ctx(), l = c.data.loans.find((x) => x.id === el.dataset.id)!, a = c.data.assets.find((x) => x.id === l.assetId)!;
      openSheet("Return kit", h`<p><strong>${a.name}</strong> <span class="muted">${a.tag}</span></p><form onsubmit="return false" class="stack-v"><div class="field"><label for="rt-c">Condition on return</label><select id="rt-c"><option value="good">Good</option><option value="fair">Fair, some wear</option><option value="needs_repair">Needs repair</option><option value="lost">Lost</option></select></div><div class="field"><label for="rt-n">Note (optional)</label><input id="rt-n" type="text" placeholder="e.g. Drive motor damaged"></div><div class="row">${btn("Return", { act: "eq-return-save", data: { id: l.id }, kind: "primary", ic: "check" })}${btn("Cancel", { act: "close-sheet" })}</div></form>`);
    },
    "eq-return-save": (el) => { const c = D.ctx(), s = getState(); const cond = val("rt-c") as Asset["condition"]; change(s, c.me, "Opened kit return", "", () => returnLoan(s, c.me, el.dataset.id!, cond, val("rt-n"), nowIso())); s.activity.pop(); closeSheet(); done(); toast(cond === "needs_repair" ? "Returned. It is marked needs repair and cannot be issued until fixed." : "Returned.", { undo: true }); },
    // ---- budget
    "bud-add": () => {
      const c = D.ctx(), f = form("bud", { category: "kit", description: "", planned: "", editionId: "" });
      openSheet("Add a budget line", h`<p class="muted">The line waits for the school leader. It is not counted as spent or committed until they approve it.</p><form onsubmit="return false" class="stack-v"><div class="field"><label for="bd-c">Category</label><select id="bd-c">${raw(Object.entries(CATEGORY_LABEL).map(([k, v]) => `<option value="${k}"${f.category === k ? " selected" : ""}>${v}</option>`).join(""))}</select></div><div class="field"><label for="bd-d">What is it for?</label><input id="bd-d" type="text" placeholder="e.g. Spare motors for the qualifier"></div><div class="field"><label for="bd-a">Amount (AED)</label><input id="bd-a" type="number" min="1" inputmode="numeric"></div><div class="field"><label for="bd-e">Event (optional)</label><select id="bd-e"><option value="">None</option>${raw(c.data.editions.filter((e) => e.endsOn >= c.today).map((e) => `<option value="${e.id}">${esc(e.name)}</option>`).join(""))}</select></div><p class="small" role="alert" id="bd-msg"></p><div class="row">${btn("Add line", { act: "bud-save", kind: "primary", ic: "check" })}${btn("Cancel", { act: "close-sheet" })}</div></form>`);
    },
    "bud-save": () => {
      const c = D.ctx(), s = getState(), amt = Number(val("bd-a")), desc = val("bd-d"), m = document.getElementById("bd-msg");
      if (!desc) { if (m) m.textContent = "Say what the line is for."; return; }
      if (!(amt > 0)) { if (m) m.textContent = "Enter an amount above zero."; return; }
      change(s, c.me, "Opened budget line", "", () => proposeLine(s, c.me, { category: val("bd-c") as BudgetLine["category"], description: desc, planned: amt, editionId: val("bd-e") }, nowIso()));
      s.activity.pop();
      closeSheet(); done(); toast("Added. It is waiting for the school leader.", { undo: true });
    },
    "bud-decide": (el) => {
      const c = D.ctx(), l = c.data.budget.find((b) => b.id === el.dataset.id)!, yes = el.dataset.yes === "1";
      openSheet(yes ? "Approve this line" : "Reject this line", h`<p><strong>${l.description}</strong><br>${money(l.planned)} · ${CATEGORY_LABEL[l.category]}</p><form onsubmit="return false" class="stack-v"><div class="field"><label for="bdn">${yes ? "Note (optional)" : "Why is it rejected?"}</label><textarea id="bdn" placeholder="${yes ? "e.g. Approved for the autumn term" : "Say why, so the admin knows what to change"}"></textarea></div><p class="small" role="alert" id="bdn-msg"></p><div class="row">${btn(yes ? "Approve" : "Reject", { act: "bud-decide-save", data: { id: l.id, yes: yes ? "1" : "0" }, kind: yes ? "primary" : "danger", ic: yes ? "check" : "x" })}${btn("Cancel", { act: "close-sheet" })}</div></form>`);
    },
    "bud-decide-save": (el) => {
      const c = D.ctx(), s = getState(), yes = el.dataset.yes === "1"; let err: string | null = null;
      change(s, c.me, "Opened budget decision", "", () => { err = decideLine(s, c.me, el.dataset.id!, yes, val("bdn"), nowIso()); });
      if (err) { s.activity.pop(); const m = document.getElementById("bdn-msg"); if (m) m.textContent = err; return; }
      s.activity.pop();
      closeSheet(); done(); toast(yes ? "Approved. It now counts as committed." : "Rejected, with your note.", { undo: true });
    },
    // ---- contacts
    "ct-edit": (el) => {
      const c = D.ctx(), g = c.data.guardians.find((x) => x.id === el.dataset.id)!;
      openSheet("Family contact details", h`<p><strong>${g.name}</strong></p><form onsubmit="return false" class="stack-v"><div class="field"><label for="ct-e">Email</label><input id="ct-e" type="email" value="${g.email}"></div><div class="field"><label for="ct-p">Phone</label><input id="ct-p" type="tel" value="${g.phone}"></div><div class="field"><label for="ct-ch">Contact by</label><select id="ct-ch">${raw(["whatsapp:WhatsApp", "email:Email", "in_app:Portal only"].map((o) => { const [k, l] = o.split(":"); return `<option value="${k}"${g.channel === k ? " selected" : ""}>${l}</option>`; }).join(""))}</select></div><div class="field"><label for="ct-l">Language</label><select id="ct-l"><option value="en"${g.lang === "en" ? " selected" : ""}>English</option><option value="ar"${g.lang === "ar" ? " selected" : ""}>Arabic</option></select></div><p class="small" role="alert" id="ct-msg"></p><div class="row">${btn("Save", { act: "ct-save", data: { id: g.id }, kind: "primary", ic: "check" })}${btn("Cancel", { act: "close-sheet" })}</div></form>`);
    },
    "ct-save": (el) => {
      const c = D.ctx(), s = getState(); let err: string | null = null;
      change(s, c.me, "Opened contact edit", "", () => { err = editContact(s, c.me, el.dataset.id!, { email: val("ct-e"), phone: val("ct-p"), channel: val("ct-ch"), lang: val("ct-l") }, nowIso()); });
      if (err) { s.activity.pop(); const m = document.getElementById("ct-msg"); if (m) m.textContent = err; return; }
      s.activity.pop(); closeSheet(); done(); toast("Contact details saved.", { undo: true });
    },
    // ---- activity log
    "log-export": async () => {
      const c = D.ctx(), rows = filteredLog(c);
      const text = toCsv([["When", "Who", "Area", "What", "About", "Detail"], ...rows.map(({ a, subject, detail }) => [a.at.replace("T", " "), a.actorName, areaOf(a.action), a.action, subject, detail])]);
      const name = `activity-log-${c.today}.csv`;
      addFile(name, "activity-log", "Activity log", "csv", logFilterLabel(), text);
      const r = await saveFile(name, text);
      toast(r === "saved" || r === "fallback" ? `${plural(rows.length, "row")} · ${logFilterLabel()}` : saveMessage(r, ""));
      render();
    },
    // ---- subject access export
    "sar-export": async (el) => {
      const c = D.ctx(), s = getState();
      const data = buildSar(s, c.me, el.dataset.id!, nowIso());
      const text = JSON.stringify(data, null, 2);
      const stu = data.student as { alias?: string; givenName?: string; familyName?: string };
      const who = stu.alias ?? `${stu.givenName} ${stu.familyName}`;
      const name = `subject-access-${who.replace(/\s+/g, "-").toLowerCase()}-${c.today}.json`;
      change(s, c.me, "Exported everything held about a student", who, () => undefined, `${text.length} characters in ${data.tookMilliseconds} ms`);
      addFile(name, "subject-access", "Subject access export", "json", who, text);
      commit();
      const r = await saveFile(name, text);
      openSheet("Subject access export", h`<div class="notice ok">${icon("circleCheck", 20)}<div class="nb"><strong id="sar-took">Done in ${data.tookMilliseconds} ms</strong>${name} · ${(text.length / 1024).toFixed(1)} KB · ${data.subjectAccessExport.pseudonymised ? "Pseudonymised: this student has no media consent, so the name is shown as an alias." : "Full record, as held."}</div></div>${r === "saved" || r === "fallback" ? "" : notice("info", saveMessage(r, ""))}<p class="small muted mt-s">The file is also in Your files on the Reports page.</p><pre class="sar-pre" tabindex="0" aria-label="Start of the file">${text.split("\n").slice(0, 28).join("\n")}\n…</pre><div class="row mt-s">${btn("Close", { act: "close-sheet" })}</div>`);
      render();
    },
  };
}

export function adminInput(el: HTMLInputElement | HTMLSelectElement, D: Deps, kind: string, isChange: boolean): boolean {
  const s = getState();
  if (kind === "impmap") { imp.map[Number(el.dataset.idx)] = el.value as Field | ""; D.render(); return true; }
  if (kind === "contacts") { contactQ.q = el.value; const c = D.ctx(); const t = document.getElementById("ct-rows"); if (t) t.innerHTML = contactRows(c).v; return true; }
  if (kind === "impfile" && isChange) {
    const f = (el as HTMLInputElement).files?.[0]; if (!f) return true;
    void f.text().then((t) => { imp.csv = t; imp.name = f.name; imp.map = autoMap(parseFile(t).headers); imp.done = null; D.render(); });
    return true;
  }
  if (kind === "role" && isChange) {
    const c = D.ctx(); let err: string | null = null; const id = el.dataset.id!;
    change(s, c.me, "Opened role change", "", () => { err = changeRole(s, c.me, id, el.value as Role, nowIso()); });
    if (err) { s.activity.pop(); D.toast(err); } else { s.activity.pop(); D.toast(`Role changed for ${c.data.people.find((p) => p.id === id)!.name}.`, { undo: true }); }
    commit(); D.render(); return true;
  }
  if (kind === "setting" && isChange) {
    const c = D.ctx(); let res!: { ok: boolean; error?: string };
    change(s, c.me, "Opened setting", "", () => { res = changeSetting(s, c.me, el.dataset.key!, el.value, nowIso()); });
    if (!res.ok) { s.activity.pop(); settingErr.v = res.error!; settingErr.key = el.dataset.key!; commit(); D.render(); return true; }
    s.activity.pop(); settingErr.v = ""; settingErr.key = "";
    commit(); D.render(); D.toast("Setting saved and written to the Activity log.", { undo: true }); return true;
  }
  return false;
}
