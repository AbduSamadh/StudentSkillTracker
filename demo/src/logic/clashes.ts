/**
 * Clash detector. Port of backend/app/services/clashes.py: an edition clashes when its event dates
 * fall inside an exam window, or overlap another edition the same squad is entered in.
 */
import type { Dataset, Edition, ExamWindow } from "../types";
import { fmtShort, overlaps } from "./dates";

export type Clash =
  | { kind: "exam_window"; windowId: string; name: string; startsOn: string; endsOn: string; years: number[] | null; reason: string }
  | { kind: "squad_double_booking"; squadId: string; squadName: string; otherEditionId: string; otherEditionName: string; reason: string };

function yearsOf(e: Edition): Set<number> | null {
  if (e.yearMin == null && e.yearMax == null) return null;
  const s = new Set<number>();
  for (let y = e.yearMin ?? 1; y <= (e.yearMax ?? 13); y++) s.add(y);
  return s;
}

export function clashesForEdition(data: Dataset, edition: Edition): Clash[] {
  const out: Clash[] = [];
  const years = yearsOf(edition);
  for (const w of data.examWindows) {
    if (!overlaps(edition.startsOn, edition.endsOn, w.startsOn, w.endsOn)) continue;
    let affected: number[] | null = null;
    if (w.years.length) {
      affected = (years ? w.years.filter((y) => years.has(y)) : [...w.years]).sort((a, b) => a - b);
      if (!affected.length) continue;
    }
    out.push({ kind: "exam_window", windowId: w.id, name: w.name, startsOn: w.startsOn, endsOn: w.endsOn, years: affected, reason: `Event dates overlap the exam window "${w.name}" (${fmtShort(w.startsOn)} to ${fmtShort(w.endsOn)}).` });
  }
  const squadIds = data.targets.filter((t) => t.editionId === edition.id).map((t) => t.squadId);
  for (const sid of squadIds) {
    const squad = data.squads.find((s) => s.id === sid);
    for (const t of data.targets.filter((x) => x.squadId === sid && x.editionId !== edition.id)) {
      const other = data.editions.find((e) => e.id === t.editionId);
      if (other && overlaps(edition.startsOn, edition.endsOn, other.startsOn, other.endsOn)) {
        out.push({ kind: "squad_double_booking", squadId: sid, squadName: squad?.name ?? sid, otherEditionId: other.id, otherEditionName: other.name, reason: `Squad "${squad?.name}" is also entered in "${other.name}" on overlapping dates.` });
      }
    }
  }
  return out;
}

export function examClashForYear(edition: Edition, year: number, windows: ExamWindow[]): ExamWindow | null {
  for (const w of windows) if (overlaps(edition.startsOn, edition.endsOn, w.startsOn, w.endsOn) && (!w.years.length || w.years.includes(year))) return w;
  return null;
}
