/** One report model feeds the screen, the HTML file, the CSV files and the PDF, so they always agree. */
import type { Domain } from "../types";
export type Cell = string | number | { withheld: string };
export interface RTable { title: string; csvName: string; head: string[]; rows: Cell[][]; note?: string; numCols?: number[] }
export interface RChart { title: string; unit: string; series: { label: string; value: number; domain?: Domain }[] }
export interface RSection { heading: string; claim?: "recorded" | "worked out"; paras?: string[]; kv?: [string, string][]; tables?: RTable[]; charts?: RChart[]; list?: string[] }
export interface Report {
  id: string; no: number; title: string; lang: "en" | "ar"; audience: string;
  params: [string, string][]; school: string; generatedBy: string; generatedAt: string; asOf: string;
  sections: RSection[]; withheld: { label: string; reason: string }[]; pseudonymised: boolean; arabicNote?: boolean;
}
export const isWithheld = (c: Cell): c is { withheld: string } => typeof c === "object" && c !== null && "withheld" in c;
export const cellText = (c: Cell): string => (isWithheld(c) ? "Withheld" : String(c));

/** Withheld cells carry short letters; the table has a key that gives each reason once. */
export const reasonCodes = (reason: string): string[] => {
  const out: string[] = [];
  if (/identify individuals|in this group|fewer than \d+ (students|\w+) are in/.test(reason) && !/subtraction/.test(reason)) out.push("a");
  if (/base of|below the minimum/.test(reason)) out.push("b");
  if (/subtraction|outside this group|worked out/.test(reason)) out.push("c");
  if (!out.length) out.push("d");
  return [...new Set(out)];
};
export const cellLabel = (c: { withheld: string }) => `Withheld ${reasonCodes(c.withheld).join(" ")}`;
const num = (rs: string[], re: RegExp, d: number) => { for (const r of rs) { const m = r.match(re); if (m) return m[1]; } return String(d); };
/** The key for one table: only the letters that table uses. */
export function withheldKey(t: RTable): { code: string; text: string }[] {
  const reasons = t.rows.flatMap((r) => r.filter(isWithheld).map((c) => c.withheld));
  const used = new Set(reasons.flatMap(reasonCodes));
  const by = (code: string) => reasons.filter((r) => reasonCodes(r).includes(code));
  const all: [string, () => string][] = [
    ["a", () => `fewer than ${num(by("a"), /fewer than (\d+)/, 5)} students, could identify individuals`],
    ["b", () => `base under ${num(by("b"), /minimum of (\d+)/, 20)}, too small for a percentage`],
    ["c", () => "hidden so it can't be worked out from a total"],
    ["d", () => "too few to show; the reason is in the appendix"],
  ];
  return all.filter(([c]) => used.has(c)).map(([code, f]) => ({ code, text: f() }));
}
