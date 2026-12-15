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
