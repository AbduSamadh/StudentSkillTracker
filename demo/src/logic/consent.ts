/**
 * Consent is a record, not a boolean. Port of backend/app/services/consent.py.
 * The current state for a (student, purpose[, edition]) is the most recent decision; a withdrawal is
 * a timestamp on it.
 *   media           -> NOT consented unless a record says so (opt-in)
 *   communications  -> consented until a guardian declines or withdraws
 *   travel / fee    -> NOT consented, requested per edition
 *   data_processing -> assumed for 13+, recorded for under-13s
 *
 * Pseudonymisation: a student without media consent never appears by name in a generated report or
 * file. The Namer gives each such student a stable alias inside one document.
 */
import type { Consent, ConsentPurpose, Dataset, Student } from "../types";

const DEFAULTS: Record<ConsentPurpose, boolean> = { media: false, communications: true, travel: false, fee_authorisation: false, data_processing: false };

export const isActive = (c: Consent | undefined) => !!c && c.decision === "granted" && !c.withdrawnOn;

export function latest(data: Dataset, studentId: string, purpose: ConsentPurpose, editionId?: string, guardianId?: string): Consent | undefined {
  let best: Consent | undefined;
  for (const c of data.consents) {
    if (c.studentId !== studentId || c.purpose !== purpose) continue;
    if ((c.editionId ?? undefined) !== editionId) continue;
    if (guardianId && c.guardianId !== guardianId) continue;
    if (!best || c.decidedOn > best.decidedOn) best = c;
  }
  return best;
}

export function hasConsent(data: Dataset, student: Student, purpose: ConsentPurpose, editionId?: string, guardianId?: string): boolean {
  const c = latest(data, student.id, purpose, editionId, guardianId);
  if (c) return isActive(c);
  if (purpose === "data_processing") return student.year + 5 >= 13;
  return DEFAULTS[purpose];
}

/** True if this guardian has declined or withdrawn communications consent for the child. */
export function communicationsBlocked(data: Dataset, studentId: string, guardianId: string): boolean {
  const c = latest(data, studentId, "communications", undefined, guardianId);
  return !!c && !isActive(c);
}

export const hasMediaConsent = (data: Dataset, student: Student) => hasConsent(data, student, "media");

export function mediaConsentedIds(data: Dataset): Set<string> {
  return new Set(data.students.filter((s) => hasMediaConsent(data, s)).map((s) => s.id));
}

export const fullName = (s: Pick<Student, "given" | "family">) => `${s.given} ${s.family}`;

/** Gives students without media consent a stable alias ("Student A") within one document. */
export class Namer {
  private aliases = new Map<string, string>();
  constructor(private data: Dataset, private consented: Set<string> = mediaConsentedIds(data)) {}
  name(studentId: string): string {
    const s = this.data.students.find((x) => x.id === studentId);
    if (!s) return "Unknown student";
    if (this.consented.has(studentId)) return fullName(s);
    let a = this.aliases.get(studentId);
    if (!a) {
      const n = this.aliases.size;
      a = `Student ${String.fromCharCode(65 + (n % 26))}${n >= 26 ? Math.floor(n / 26) : ""} (no media consent)`;
      this.aliases.set(studentId, a);
    }
    return a;
  }
  first(studentId: string): string {
    const s = this.data.students.find((x) => x.id === studentId);
    return s && this.consented.has(studentId) ? s.given : this.name(studentId).replace(" (no media consent)", "");
  }
  pseudonymised(): boolean {
    return this.aliases.size > 0;
  }
  aliasCount() {
    return this.aliases.size;
  }
  /** Belt and braces: replace any real name that slipped into free text. */
  redact(text: string): string {
    let out = text;
    for (const s of this.data.students) {
      if (this.consented.has(s.id)) continue;
      const alias = this.name(s.id);
      out = out.split(fullName(s)).join(alias);
      if (s.nameAr) out = out.split(s.nameAr).join(alias);
    }
    return out;
  }
}

/** Names of non-consented students that appear in a text. Empty means nothing leaked. */
export function findLeaks(data: Dataset, text: string, consented: Set<string> = mediaConsentedIds(data)): string[] {
  const leaks: string[] = [];
  for (const s of data.students) {
    if (consented.has(s.id)) continue;
    if (text.includes(fullName(s)) || (s.nameAr && text.includes(s.nameAr))) leaks.push(fullName(s));
  }
  return leaks;
}
