import type { Domain } from "../types";
import { LEVEL_NAMES, LEVEL_NAMES_AR } from "../logic/readiness";
import { DOMAIN_ICON, icon, type IconName } from "./icons";
import { esc, h, join, raw, Safe } from "./h";

export const DOMAIN_ORDER: Domain[] = ["Coding", "Robotics", "AI", "Engineering", "Design", "Science", "Collaboration"];
export const DOMAIN_LABEL: Record<Domain, string> = { Coding: "Coding", Robotics: "Robotics", AI: "Artificial intelligence", Engineering: "Engineering", Science: "Science", Design: "Design", Collaboration: "Collaboration and communication" };
export const DOMAIN_LABEL_AR: Record<Domain, string> = { Coding: "البرمجة", Robotics: "الروبوتات", AI: "الذكاء الاصطناعي", Engineering: "الهندسة", Science: "العلوم", Design: "التصميم", Collaboration: "التعاون والتواصل" };
export const TIER_LABEL: Record<string, string> = { school: "School", inter_school: "Inter-school", emirate: "Emirate", national: "National", international: "International" };
export const TIER_LABEL_AR: Record<string, string> = { school: "المدرسة", inter_school: "بين المدارس", emirate: "الإمارة", national: "الوطني", international: "الدولي" };

export const domainIcon = (d: Domain, size = 16) => h`<span class="dom-i d-${d}">${icon(DOMAIN_ICON[d], size)}</span>`;
/** Tinted square icon plus the domain name. A domain colour never appears without its name. */
export const domainChip = (d: Domain, o: { size?: "sm" | "lg"; ar?: boolean } = {}) =>
  h`<span class="dom d-${d} ${o.size ?? ""}"><span class="dom-i">${icon(DOMAIN_ICON[d], o.size === "lg" ? 22 : o.size === "sm" ? 13 : 16)}</span><span>${o.ar ? DOMAIN_LABEL_AR[d] : DOMAIN_LABEL[d]}</span></span>`;

/** Four small squares filled up to the level, plus the level word. Never the colour alone. */
export function levelPill(level: number, o: { ar?: boolean; word?: string } = {}): Safe {
  const name = o.word ?? (o.ar ? LEVEL_NAMES_AR[level] : LEVEL_NAMES[level]);
  const sq = [1, 2, 3, 4].map((i) => `<span class="lv-sq${i <= level ? " on" : ""}"></span>`).join("");
  return raw(`<span class="lv lv-${level || 0}${level ? "" : " none"}" role="img" aria-label="${level ? `Level ${level} of 4, ` : ""}${esc(name)}"><span class="lv-sqs" aria-hidden="true">${sq}</span><span class="lv-word">${esc(name)}</span></span>`);
}

/** A 10 px bar with a threshold tick and the value as text. */
export function meter(percent: number | null, threshold: number | null = 80, o: { big?: boolean; short?: boolean; label?: string } = {}): Safe {
  if (percent === null) return h`<span class="muted small">No requirements yet</span>`;
  return raw(`<span class="meter${o.big ? " big" : ""}${o.short ? " short" : ""}" style="--v:${percent};--t:${threshold ?? 0}" role="img" aria-label="${esc(o.label ?? "Readiness")} ${percent}%${threshold === null ? "" : `, threshold ${threshold}%`}"><span class="meter-bar"><span class="meter-fill"></span>${threshold === null ? "" : '<span class="meter-tick"></span>'}</span><span class="meter-val">${percent}%</span></span>`);
}

export function kpi(o: { icon: IconName; label: string; value: Safe | string; sub?: string; base?: string; caption?: string; tone?: number; href?: string; withheld?: boolean; small?: Safe | string; compact?: boolean }): Safe {
  const inner = h`<div class="kpi-top"><span class="kpi-icon">${icon(o.icon, 18)}</span><span class="l">${o.label}</span></div>
    <div class="v">${o.value}${o.small ? h` <small>${o.small}</small>` : ""}</div>
    ${o.base ? h`<div class="base">${o.base}</div>` : ""}${o.caption ? h`<div class="cap">${o.caption}</div>` : ""}`;
  const cls = `kpi k${o.tone ?? 1}${o.withheld ? " withheld" : ""}${o.compact ? " compact" : ""}`;
  return o.href ? raw(`<a class="${cls}" href="${esc(o.href)}">${inner}</a>`) : raw(`<div class="${cls} lift">${inner}</div>`);
}

/** A skill named the same way everywhere in staff screens: the taxonomy name, short, with the code small after it. */
export const shortName = (n: string, max = 44) => (n.length <= max ? n : n.slice(0, n.lastIndexOf(" ", max)).replace(/[ ,;:]+$/, "") + "…");
export const skillLabel = (k: { name: string; code: string }, extra = "") => h`<span title="${k.name} (${k.code})">${shortName(k.name)}${extra ? ` · ${extra}` : ""}</span> <span class="faint-code">${k.code}</span>`;

export const tag = (text: string, kind: "ok" | "warn" | "bad" | "accent" | "spark" | "outline" | "" = "", ic?: IconName) => h`<span class="tag ${kind}">${ic ? icon(ic, 13) : ""}${text}</span>`;
export const notice = (kind: "ok" | "warn" | "bad" | "info" | "", title: string, body?: Safe | string, ic?: IconName) =>
  h`<div class="notice ${kind}" ${kind === "bad" ? raw('role="alert"') : ""}>${icon(ic ?? (kind === "ok" ? "circleCheck" : kind === "warn" ? "warn" : kind === "bad" ? "alert" : "info"), 20)}<div class="nb"><strong>${title}</strong>${body ?? ""}</div></div>`;
export const empty = (title: string, body: string, action?: Safe) => h`<div class="empty"><h3>${title}</h3><p>${body}</p>${action ?? ""}</div>`;
export const eyebrow = (t: string) => h`<p class="eyebrow">${t}</p>`;
export const hl = (t: string) => h`<span class="hl">${t}</span>`;
export const btn = (label: string, o: { act?: string; data?: Record<string, string>; kind?: "primary" | "danger" | "ghost" | ""; ic?: IconName; href?: string; sm?: boolean; disabled?: boolean; id?: string; title?: string } = {}): Safe => {
  const cls = `btn ${o.kind ?? ""} ${o.sm ? "sm" : ""}`.trim();
  const data = Object.entries(o.data ?? {}).map(([k, v]) => ` data-${k}="${esc(v)}"`).join("");
  const body = `${o.ic ? icon(o.ic, 16).v : ""}<span>${esc(label)}</span>`;
  if (o.href) return raw(`<a class="${cls}" href="${esc(o.href)}"${o.id ? ` id="${esc(o.id)}"` : ""}${o.title ? ` title="${esc(o.title)}"` : ""}>${body}</a>`);
  return raw(`<button type="button" class="${cls}"${o.act ? ` data-act="${esc(o.act)}"` : ""}${data}${o.id ? ` id="${esc(o.id)}"` : ""}${o.disabled ? " disabled" : ""}${o.title ? ` title="${esc(o.title)}"` : ""}>${body}</button>`);
};

export function avatar(name: string, o: { alias?: boolean; lg?: boolean } = {}) {
  const ini = o.alias ? "?" : name.split(/\s+/).filter((w) => /^[\p{L}]/u.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return h`<span class="avatar${o.lg ? " lg" : ""}${o.alias ? " alias" : ""}" aria-hidden="true">${ini}</span>`;
}

export const wordmark = (school: string) =>
  raw(`<a class="brand" href="#home" aria-label="Skills Tracker, ${esc(school)}, home"><svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><rect class="bg" width="32" height="32" rx="9"/><path class="sp" d="M16 5.5c.7 5.6 4.9 9.8 10.5 10.5-5.6.7-9.8 4.9-10.5 10.5C15.3 20.9 11.1 16.7 5.5 16 11.1 15.3 15.3 11.1 16 5.5Z"/></svg><span class="brand-word">Skills Tracker</span><span class="brand-school">${esc(school)}</span></a>`);

/** Table with a header and rows of Safe cells. `stack` makes it a list of cards on phones. */
export function table(o: { caption?: string; head: { label: string; num?: boolean }[]; rows: (Safe | string | number)[][]; rowClass?: (i: number) => string; rowAttr?: (i: number) => string; firstIsHeader?: boolean }): Safe {
  const head = o.head.map((c) => `<th scope="col"${c.num ? ' class="num"' : ""}>${esc(c.label)}</th>`).join("");
  const body = o.rows.map((r, i) => `<tr class="${o.rowClass?.(i) ?? ""}" ${o.rowAttr?.(i) ?? ""}>${r.map((c, j) => {
    const lab = ` data-label="${esc(o.head[j]?.label ?? "")}"`;
    const cell = c instanceof Safe ? c.v : esc(c);
    return j === 0 && o.firstIsHeader !== false ? `<th scope="row"${lab}>${cell}</th>` : `<td${o.head[j]?.num ? ' class="num"' : ""}${lab}>${cell}</td>`;
  }).join("")}</tr>`).join("");
  return raw(`<div class="table-wrap"><table class="data stack">${o.caption ? `<caption class="sr-only">${esc(o.caption)}</caption>` : ""}<thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`);
}
export { join };
