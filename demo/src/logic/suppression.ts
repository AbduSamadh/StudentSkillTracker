/**
 * Small-number suppression. Port of backend/app/services/reporting/suppression.py.
 *   1. Every figure carries its denominator.
 *   2. No percentage on a base under 20; any cell under 5 is withheld; the complement of a withheld
 *      cell is withheld too. Withheld figures are listed with the reason, never silently dropped.
 */
import { roundHalfUp } from "./dates";

export const MIN_BASE_FOR_PERCENT = 20;
export const MIN_BASE_FOR_CELL = 5;

export interface Limits {
  minBasePercent: number;
  minCell: number;
}
export type WithheldRule = "no_base" | "base" | "cell" | "remainder" | "sample";
export interface Figure {
  label: string;
  kind: "percent" | "count" | "money" | "number";
  value: number | null;
  numerator: number | null;
  denominator: number | null;
  denominatorLabel: string | null;
  withheld: boolean;
  reason: string | null;
  rule: WithheldRule | null;
  min: number | null;
  claim: "measured" | "inferred";
  unit?: string;
}

/** The floors cannot be lowered below the law of the model: 20 for a percentage, 5 for a cell. */
export const limits = (l?: Partial<Limits>): Limits => ({
  minBasePercent: Math.max(l?.minBasePercent ?? MIN_BASE_FOR_PERCENT, MIN_BASE_FOR_PERCENT),
  minCell: Math.max(l?.minCell ?? MIN_BASE_FOR_CELL, MIN_BASE_FOR_CELL),
});

const base = (label: string, kind: Figure["kind"], over: Partial<Figure>): Figure => ({
  label, kind, value: null, numerator: null, denominator: null, denominatorLabel: null, withheld: false, reason: null, rule: null, min: null, claim: "measured", ...over,
});
const withhold = (f: Figure, reason: string, rule: WithheldRule, min: number | null = null): Figure => {
  f.withheld = true; f.reason = reason; f.value = null; f.rule = rule; f.min = min;
  return f;
};

/** For a cell that is only hidden because its partner was: the reason is the complement rule. */
export const forceWithhold = (f: Figure, reason: string): Figure => withhold(f, reason, "remainder", null);

export function percent(num: number, den: number, lim: Partial<Limits> | undefined, o: { label: string; denominatorLabel?: string; applyBaseRule?: boolean; claim?: Figure["claim"] }): Figure {
  const L = limits(lim);
  const dl = o.denominatorLabel ?? "students";
  const apply = o.applyBaseRule !== false;
  const f = base(o.label, "percent", { numerator: num, denominator: den, denominatorLabel: dl, claim: o.claim ?? "measured", unit: "%" });
  if (den <= 0) return withhold(f, "there is no base to calculate from", "no_base");
  if (apply && den < L.minBasePercent) return withhold(f, `the base of ${den} ${dl} is below the minimum of ${L.minBasePercent} for publishing a percentage`, "base", L.minBasePercent);
  if (apply && num > 0 && num < L.minCell) return withhold(f, `fewer than ${L.minCell} ${dl} are in this group`, "cell", L.minCell);
  if (apply && den - num > 0 && den - num < L.minCell) return withhold(f, `fewer than ${L.minCell} ${dl} are outside this group`, "remainder", L.minCell);
  f.value = roundHalfUp((num * 100) / den, 0);
  return f;
}

export function count(n: number, lim: Partial<Limits> | undefined, o: { label: string; denominator?: number; denominatorLabel?: string; applyCellRule?: boolean; claim?: Figure["claim"] }): Figure {
  const L = limits(lim);
  const f = base(o.label, "count", { value: n, numerator: n, denominator: o.denominator ?? null, denominatorLabel: o.denominatorLabel ?? null, claim: o.claim ?? "measured" });
  if (o.applyCellRule !== false && n > 0 && n < L.minCell) return withhold(f, `fewer than ${L.minCell} students: the cell could identify individuals`, "cell", L.minCell);
  return f;
}

export function money(amount: number | null, o: { label: string; currency?: string; denominator?: number; denominatorLabel?: string }): Figure {
  return base(o.label, "money", { value: amount, numerator: amount, denominator: o.denominator ?? null, denominatorLabel: o.denominatorLabel ?? null, unit: o.currency ?? "AED" });
}

export function number(value: number | null, lim: Partial<Limits> | undefined, o: { label: string; denominator: number; denominatorLabel: string; claim?: Figure["claim"] }): Figure {
  const L = limits(lim);
  const f = base(o.label, "number", { value, numerator: value, denominator: o.denominator, denominatorLabel: o.denominatorLabel, claim: o.claim ?? "measured" });
  if (o.denominator < L.minCell) return withhold(f, `based on fewer than ${L.minCell} ${o.denominatorLabel}`, "sample", L.minCell);
  return f;
}

export const fmtNum = (n: number) => n.toLocaleString("en-GB");

/** The plain-text form used on screen, in CSV and in PDF. */
export function display(f: Figure): string {
  if (f.withheld) return "Withheld";
  if (f.value === null) return "—";
  switch (f.kind) {
    case "percent": return `${f.value}% (${f.numerator} of ${f.denominator} ${f.denominatorLabel})`;
    case "money": {
      let s = `${f.unit} ${fmtNum(f.value)}`;
      if (f.denominator != null) s += ` of ${f.unit} ${fmtNum(f.denominator)} ${f.denominatorLabel ?? ""}`.trimEnd();
      return s;
    }
    case "count": return f.denominator != null ? `${f.value} of ${f.denominator} ${f.denominatorLabel ?? ""}`.trimEnd() : String(f.value);
    case "number": return `${Number.isInteger(f.value) ? f.value : f.value.toFixed(1)} (n = ${f.denominator} ${f.denominatorLabel})`;
  }
}

/** Collects figures and lists every withheld one with its reason (the report appendix). */
export class Withheld {
  items: { label: string; reason: string }[] = [];
  figure(f: Figure): Figure {
    if (f.withheld && f.reason) this.items.push({ label: f.label, reason: f.reason });
    return f;
  }
}

/**
 * A grid of counts: any non-zero cell under the cell minimum is withheld, and so is the complement
 * (the cell that could be subtracted from the total to reveal it). Returns a withheld flag per cell.
 */
export function suppressCells(cells: number[], lim?: Partial<Limits>): { withheld: boolean[]; reasons: (WithheldRule | null)[] } {
  const L = limits(lim);
  const total = cells.reduce((a, b) => a + b, 0);
  const withheld = cells.map((c) => c > 0 && c < L.minCell);
  const reasons: (WithheldRule | null)[] = withheld.map((w) => (w ? "cell" : null));
  if (withheld.some(Boolean)) {
    // Withholding one cell must not be reversible from the total: withhold the smallest other non-zero cell too.
    const exposed = withheld.filter(Boolean).length === 1;
    if (exposed) {
      let best = -1;
      cells.forEach((c, i) => { if (!withheld[i] && c > 0 && (best < 0 || c < cells[best])) best = i; });
      if (best >= 0) { withheld[best] = true; reasons[best] = "remainder"; }
    }
  }
  void total;
  return { withheld, reasons };
}
