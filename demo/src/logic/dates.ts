import type { ISODate, ISODateTime } from "../types";

/** The model's fixed "today": Tuesday 15 December 2026, Asia/Dubai. */
export const DEMO_TODAY: ISODate = "2026-12-15";
export const DEMO_TIME = "08:30";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const AR_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

const toUtc = (d: ISODate) => {
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, day);
};
const fromUtc = (t: number): ISODate => new Date(t).toISOString().slice(0, 10);

export const addDays = (d: ISODate, n: number): ISODate => fromUtc(toUtc(d) + n * 86400000);
export const daysBetween = (a: ISODate, b: ISODate): number => Math.round((toUtc(b) - toUtc(a)) / 86400000);
export const weekday = (d: ISODate): number => new Date(toUtc(d)).getUTCDay();
export const dayName = (d: ISODate) => DAYS[weekday(d)];
export const year = (d: ISODate) => Number(d.slice(0, 4));
export const month = (d: ISODate) => Number(d.slice(5, 7));
export const monthLong = (d: ISODate) => MONTHS_LONG[month(d) - 1];
export const monthKey = (d: ISODate) => d.slice(0, 7);

/** 15 Dec 2026 */
export const fmtDate = (d: ISODate) => `${Number(d.slice(8, 10))} ${MONTHS[month(d) - 1]} ${year(d)}`;
/** Tue 15 Dec */
export const fmtShort = (d: ISODate) => `${dayName(d)} ${Number(d.slice(8, 10))} ${MONTHS[month(d) - 1]}`;
/** Tue 15 Dec 2026 */
export const fmtFull = (d: ISODate) => `${dayName(d)} ${fmtDate(d)}`;
export const fmtDateAr = (d: ISODate) => `${Number(d.slice(8, 10))} ${AR_MONTHS[month(d) - 1]} ${year(d)}`;
export const fmtFullAr = (d: ISODate) => `${AR_DAYS[weekday(d)]} ${fmtDateAr(d)}`;
export const fmtRange = (a: ISODate, b: ISODate) => (a === b ? fmtDate(a) : year(a) === year(b) && month(a) === month(b) ? `${Number(a.slice(8, 10))}–${fmtDate(b)}` : `${fmtShort(a)} – ${fmtDate(b)}`);
export const fmtDateTime = (t: ISODateTime) => `${fmtDate(t.slice(0, 10))}, ${t.slice(11, 16)}`;
export const relDays = (d: ISODate, today: ISODate = DEMO_TODAY) => {
  const n = daysBetween(today, d);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
};
export const overlaps = (aS: ISODate, aE: ISODate, bS: ISODate, bE: ISODate) => aS <= bE && bS <= aE;

/** Half-terms run from 15 Aug, 21 Oct, 1 Jan, 16 Feb, 1 Apr, 21 May (port of insights.half_term). */
export function halfTerm(d: ISODate): { id: string; start: ISODate; end: ISODate; label: string } {
  const y = year(d);
  const year0 = month(d) >= 8 ? y : y - 1;
  const starts: [number, ISODate][] = [
    [1, `${year0}-08-15`],
    [2, `${year0}-10-21`],
    [3, `${year0 + 1}-01-01`],
    [4, `${year0 + 1}-02-16`],
    [5, `${year0 + 1}-04-01`],
    [6, `${year0 + 1}-05-21`],
    [7, `${year0 + 1}-08-15`],
  ];
  for (let i = 0; i < 6; i++) {
    const [n, s] = starts[i];
    if (s <= d && d < starts[i + 1][1]) {
      return { id: `${year0}-${String(year0 + 1).slice(2)}-HT${n}`, start: s, end: addDays(starts[i + 1][1], -1), label: `Half-term ${n}, ${year0}–${String(year0 + 1).slice(2)}` };
    }
  }
  return halfTerm(`${year0}-07-31`);
}

/** Round half up (away from zero for positives), tolerant of binary float noise. */
export function roundHalfUp(x: number, digits = 0): number {
  const f = 10 ** digits;
  return Math.floor(x * f + 0.5 + 1e-9) / f;
}
