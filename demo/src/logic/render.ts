/** Tiny template renderer for message templates: {{ var }} and {% if var %}...{% endif %}. */
export function renderTemplate(tpl: string, vars: Record<string, string | undefined>): string {
  const withIf = tpl.replace(/\{%\s*if\s+(\w+)\s*%\}([\s\S]*?)\{%\s*endif\s*%\}/g, (_m, k, inner) => (vars[k] ? inner : ""));
  return withIf.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k) => vars[k] ?? "");
}
export const variablesIn = (tpl: string): string[] => [...new Set([...tpl.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))];

import { fmtFull, fmtFullAr } from "./dates";
const KIT_AR: Record<string, string> = { lunch: "غداء", water: "ماء", "school pe kit": "ملابس الرياضة المدرسية", "closed shoes": "حذاء مغلق", laptop: "حاسوب محمول", charger: "شاحن", "safety glasses": "نظارات السلامة", "team shirt": "قميص الفريق", "water bottle": "قارورة ماء", snacks: "وجبة خفيفة" };
/** Translates a comma-separated kit list where it can; anything unknown stays as written (and is isolated on screen). */
export const translateKit = (list: string) => list.split(/\s*,\s*/).map((x) => KIT_AR[x.trim().toLowerCase()] ?? x).join("، ");
const FSI = "⁨", PDI = "⁩";
/** Wraps Latin runs in Unicode isolates so punctuation and neighbouring Arabic keep their place. */
export function isolateLatin(text: string): string {
  return text.replace(/[A-Za-z0-9][A-Za-z0-9 .,'’&()\-—:@/+#]*[A-Za-z0-9)]|[A-Za-z]/g, (m) => (/[A-Za-z]/.test(m) ? `${FSI}${m}${PDI}` : m));
}
export const stripIsolates = (t: string) => t.replace(/[⁦-⁩]/g, "");
const joinAr = (xs: string[]) => (xs.length <= 1 ? xs.join("") : xs.length === 2 ? `${xs[0]} و${xs[1]}` : `${xs.slice(0, -1).join("، ")}، و${xs[xs.length - 1]}`);

export interface VarInput {
  lang: "en" | "ar";
  guardian: { name: string; nameAr?: string };
  students: { given: string; nameAr?: string }[];
  edition?: { name: string; nameAr?: string; startsOn: string; venue: string; venueAr?: string };
  squad?: { name: string; nameAr?: string };
  school: { name: string; nameAr: string };
  summary?: string;
  extra?: Record<string, string>;
}
export function msgVars(i: VarInput): Record<string, string> {
  const ar = i.lang === "ar";
  const first = (s: { given: string; nameAr?: string }) => (ar && s.nameAr ? s.nameAr.split(" ")[0] : s.given);
  const names = i.students.map(first);
  const v: Record<string, string> = {
    ...(i.extra ?? {}),
    guardian_name: ar ? i.guardian.nameAr ?? i.guardian.name : i.guardian.name,
    child_name: names[0] ?? "", child_names: ar ? joinAr(names) : names.join(" and "),
    school_name: ar ? i.school.nameAr : i.school.name, portal_link: "https://falconheights.example/family",
    progress_summary: i.summary ?? "",
  };
  v.squad_name = i.squad ? (ar ? i.squad.nameAr ?? i.squad.name : i.squad.name) : v.squad_name ?? "";
  if (i.edition) {
    v.edition_name = ar ? i.edition.nameAr ?? i.edition.name : i.edition.name;
    v.event_date = ar ? fmtFullAr(i.edition.startsOn) : fmtFull(i.edition.startsOn);
    v.venue = ar ? i.edition.venueAr ?? i.edition.venue : i.edition.venue;
  } else { v.edition_name ??= ""; v.event_date ??= ""; v.venue ??= ""; }
  if (ar && v.kit_list) v.kit_list = i.extra?.kit_list_ar || translateKit(v.kit_list);
  return v;
}
