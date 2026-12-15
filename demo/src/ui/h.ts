/** Safe HTML templating: values from data are escaped unless they are already Safe. */
export class Safe {
  constructor(readonly v: string) {}
  toString() {
    return this.v;
  }
}
export const raw = (s: string) => new Safe(s);
export const esc = (s: unknown): string => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Val = Safe | string | number | boolean | null | undefined | Val[];
const one = (v: Val): string => (v instanceof Safe ? v.v : Array.isArray(v) ? v.map(one).join("") : v === null || v === undefined || v === false || v === true ? "" : esc(v));

export function h(strings: TemplateStringsArray, ...vals: Val[]): Safe {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += one(vals[i]) + strings[i + 1];
  return new Safe(out);
}
export const join = (xs: Val[], sep = ""): Safe => new Safe(xs.map(one).join(sep));
export const text = (v: Val) => one(v);
