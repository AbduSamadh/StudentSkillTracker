import { h, raw, esc, Safe } from "../ui/h";
import { btn, empty, eyebrow, hl, notice, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { form } from "../ui/forms";
import { currentSeasonId, mySquads, scopedStudents } from "../logic/access";
import { fullName } from "../logic/summary";
import { fmtDateTime, halfTerm } from "../logic/dates";
import { nowIso } from "../store";
import { REPORTS, build, reportDef, type Params } from "../reports/builders";
import { csvFiles, htmlFile, pdfBytes, sheetHtml } from "../reports/render";
import { cap, initDownloads, saveFile, saveMessage } from "../ui/download";
import type { Report } from "../reports/model";
import type { Ctx } from "./ctx";
import { plural } from "./ctx";
import type { Deps } from "../teacher";

export interface ReportFile { id: string; name: string; reportId: string; title: string; format: string; params: string; at: string; size: number; data: string | Blob }
export const files: ReportFile[] = [];
export const clearFiles = () => { files.length = 0; };
export const rf = () => form("rpt", { studentId: "", squadId: "", lang: "en", seasonId: "", messageId: "", from: "", to: "" });
export const busy = { v: "" };

const newestFirst = <T extends { releasedOn?: string; createdOn: string }>(a: T[]) => [...a].sort((x, y) => ((y.releasedOn ?? y.createdOn) < (x.releasedOn ?? x.createdOn) ? -1 : 1));
export function paramsOf(c: Ctx): Params {
  const f = rf(); const d = c.data;
  const students = scopedStudents(d, c.me);
  const squads = c.me.role === "teacher" ? mySquads(d, c.me) : d.squads.filter((s) => s.seasonId === currentSeasonId(d));
  const msgs = newestFirst(d.messages.filter((m) => d.deliveries.some((x) => x.messageId === m.id)));
  return { studentId: f.studentId || students.find((s) => s.id === "st-hamda")?.id || students[0]?.id, squadId: f.squadId || squads[0]?.id, lang: f.lang, seasonId: f.seasonId || currentSeasonId(d), messageId: f.messageId || msgs[0]?.id, from: f.from || halfTerm(c.today).start, to: f.to || c.today };
}
export const make = (c: Ctx, id: string, lang?: "en" | "ar"): Report => build(c.state, c.me, id, { ...paramsOf(c), ...(lang ? { lang } : {}) }, nowIso(), c.today);
const allowed = (c: Ctx) => REPORTS.filter((r) => r.who.includes(c.me.role as never));

function paramControls(c: Ctx, id: string): Safe {
  const def = reportDef(id), f = rf(), d = c.data, p = paramsOf(c);
  const sel = (name: string, key: string, label: string, opts: [string, string][], cur: string) => h`<div class="field"><label for="rp-${key}-${id}">${label}</label><select id="rp-${key}-${id}" data-input="form" data-form="rpt" data-key="${key}">${opts.map(([v, l]) => raw(`<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`))}</select></div>`;
  const students = scopedStudents(d, c.me).sort((a, b) => (a.family + a.given < b.family + b.given ? -1 : 1));
  const squads = c.me.role === "teacher" ? mySquads(d, c.me) : d.squads.filter((s) => s.seasonId === currentSeasonId(d));
  return h`<div class="gridform">
    ${def.params.includes("student") ? sel("student", "studentId", "Student", students.map((s) => [s.id, fullName(s)] as [string, string]), p.studentId ?? "") : ""}
    ${def.params.includes("lang") ? sel("lang", "lang", "Language", [["en", "English"], ["ar", "العربية"]], f.lang) : ""}
    ${def.params.includes("squad") ? sel("squad", "squadId", "Squad", squads.map((s) => [s.id, s.name] as [string, string]), p.squadId ?? "") : ""}
    ${def.params.includes("season") ? sel("season", "seasonId", "Season", d.seasons.map((s) => [s.id, s.name] as [string, string]), p.seasonId ?? "") : ""}
    ${def.params.includes("message") ? sel("message", "messageId", "Message", newestFirst(d.messages.filter((m) => d.deliveries.some((x) => x.messageId === m.id))).map((m) => [m.id, m.title] as [string, string]), p.messageId ?? "") : ""}
    ${def.params.includes("range") ? h`<div class="field"><label for="rp-from-${id}">From</label><input id="rp-from-${id}" type="date" data-input="form" data-form="rpt" data-key="from" value="${p.from ?? ""}"></div><div class="field"><label for="rp-to-${id}">To</label><input id="rp-to-${id}" type="date" data-input="form" data-form="rpt" data-key="to" value="${p.to ?? ""}"></div>` : ""}</div>`;
}
const dlButtons = (c: Ctx, id: string, compact: boolean): Safe => {
  if (cap.state === "none") return h`<span class="small muted">Downloads are not available here. You can read the report on screen.</span>`;
  const b = (f: string, label: string, ic: Parameters<typeof icon>[0], extra: Record<string, string> = {}) => btn(busy.v === `${id}-${f}` ? "Preparing PDF…" : label, { act: "rpt-gen", data: { id, fmt: f, ...extra }, ic, sm: true, id: `rpt-${id}-${f}${extra.lang ? "-" + extra.lang : ""}` });
  return h`${b("pdf", "PDF", "file")}${b("csv", "CSV", "download")}${b("html", "HTML", "code")}${id === "student-profile" && !compact ? b("html", "HTML (Arabic)", "languages", { lang: "ar" }) : ""}`;
};

export function reportsView(c: Ctx): Safe {
  if (cap.state === "unknown") void initDownloads().then(() => { if (cap.state !== "unknown") document.dispatchEvent(new CustomEvent("rerender")); });
  const list = allowed(c);
  return h`<header class="page-head">${eyebrow("Programme")}<h1>${hl("Reports")}</h1><p>Nine reports, each as a view on screen, a PDF, CSV files and a standalone HTML file. Every one carries who made it, when, what it is based on, what was worked out rather than recorded, and every figure that was withheld.</p></header>
    ${cap.state === "none" ? notice("info", "Downloads are not available here", "The reports can still be read on screen.") : ""}
    <div class="stack-v mt">${list.map((r) => h`<article class="panel" id="card-${r.id}"><div class="panel-head"><h2><a href="#report-${r.id}">${r.no}. ${r.title}</a></h2><span class="row">${r.audience.map((a) => tag(a, "outline"))}</span></div><p class="muted">${r.blurb}</p>
      ${r.params.length ? h`<div class="mt-s">${paramControls(c, r.id)}</div>` : ""}
      <div class="row mt">${btn("View", { href: `#report-${r.id}`, ic: "eye", kind: "primary", sm: true, id: `view-${r.id}` })}${dlButtons(c, r.id, true)}${r.id === "student-profile" ? btn("HTML (Arabic)", { act: "rpt-gen", data: { id: r.id, fmt: "html", lang: "ar" }, ic: "languages", sm: true, id: `rpt-${r.id}-html-ar` }) : ""}</div></article>`)}</div>
    ${filesSection(c)}`;
}

export function filesSection(c: Ctx): Safe {
  void c;
  return h`<section class="panel mt-l" id="your-files"><div class="panel-head"><h2>Your files</h2>${tag(plural(files.length, "file"), "outline")}</div>
    ${files.length ? h`<div class="table-wrap mt-s"><table class="data stack"><thead><tr><th>File</th><th>Report</th><th>Format</th><th>Parameters</th><th>Generated</th><th class="num">Size</th><th><span class="sr-only">Download</span></th></tr></thead><tbody>${[...files].reverse().map((f) => h`<tr><th scope="row" data-label="File">${f.name}</th><td data-label="Report">${f.title}</td><td data-label="Format">${tag(f.format.toUpperCase(), "accent")}</td><td data-label="Parameters">${f.params}</td><td data-label="Generated">${fmtDateTime(f.at)}</td><td class="num" data-label="Size">${f.size < 1024 ? f.size + " B" : (f.size / 1024).toFixed(1) + " KB"}</td><td>${cap.state === "none" ? "" : btn("Download again", { act: "rpt-again", data: { id: f.id }, sm: true, ic: "download" })}</td></tr>`)}</tbody></table></div>` : empty("No files yet", "Every report you generate in this visit is listed here, with when it was made and its parameters, so you can download it again.")}</section>`;
}

export function reportView(c: Ctx, id: string): Safe {
  const def = REPORTS.find((r) => r.id === id);
  if (!def || !def.who.includes(c.me.role as never)) return empty("This report is not available to you", "Reports are limited to the people they are written for.", btn("Back to reports", { href: "#reports", ic: "arrowLeft" }));
  void initDownloads();
  const rep = make(c, id);
  const csvs = csvFiles(rep);
  return h`<header class="page-head"><a href="#reports" class="small">${icon("arrowLeft", 14)} All reports</a><p class="eyebrow mt-s">Report ${def.no} of 9</p><h1>${def.title}</h1></header>
    <section class="panel">${def.params.length ? h`${paramControls(c, id)}` : ""}
      <div class="row ${def.params.length ? "mt" : ""}">${dlButtons(c, id, false)}</div>
      ${cap.state === "none" ? "" : h`<div class="row mt-s small muted">CSV, one file per table:${csvs.map((f, i) => btn(f.name.replace(`${id}-`, "").replace(".csv", ""), { act: "rpt-gen", data: { id, fmt: "csv", table: String(i) }, sm: true, kind: "ghost" }))}</div>`}</section>
    <div class="mt" id="report-sheet">${raw(sheetHtml(rep))}</div>`;
}

export function reportActions(D: Deps): Record<string, (el: HTMLElement) => void> {
  return {
    "rpt-gen": async (el) => {
      const c = D.ctx(); const id = el.dataset.id!, fmt = el.dataset.fmt!;
      if (busy.v) return;
      busy.v = `${id}-${fmt}`; if (fmt === "pdf") { D.render(); await new Promise((r) => setTimeout(r, 40)); }
      try {
        const lang = (el.dataset.lang as "en" | "ar" | undefined) ?? (fmt === "pdf" ? "en" : undefined);
        const rep = make(c, id, id === "student-profile" ? (lang ?? (rf().lang as "en" | "ar")) : undefined);
        if (fmt === "pdf" && id === "student-profile" && rf().lang === "ar") rep.arabicNote = true;
        const base = `${id}${rep.lang === "ar" ? "-ar" : ""}-${c.today}`;
        let name = `${base}.${fmt}`, data: string | Blob;
        if (fmt === "pdf") data = pdfBytes(rep);
        else if (fmt === "csv") { const f = csvFiles(rep)[Number(el.dataset.table ?? 0)]; name = f.name.replace(".csv", `-${c.today}.csv`); data = f.text; }
        else data = htmlFile(rep);
        const f: ReportFile = { id: `f${files.length + 1}-${Date.now()}`, name, reportId: id, title: rep.title, format: fmt, params: rep.params.map(([k, v]) => `${k}: ${v}`).join(", "), at: nowIso(), size: data instanceof Blob ? data.size : new Blob([data]).size, data };
        files.push(f);
        const r = await saveFile(name, data);
        D.toast(r === "saved" || r === "fallback" ? `${rep.title}: ${fmt.toUpperCase()} ready (${name}).` : saveMessage(r, ""));
      } finally { busy.v = ""; D.render(); }
    },
    "rpt-again": async (el) => {
      const f = files.find((x) => x.id === el.dataset.id); if (!f) return;
      const r = await saveFile(f.name, f.data);
      D.toast(r === "saved" || r === "fallback" ? `Downloaded ${f.name} again.` : saveMessage(r, ""));
    },
  };
}
void fullName;
