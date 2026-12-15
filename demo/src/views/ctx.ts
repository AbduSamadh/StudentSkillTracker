import type { Dataset, Lang, Person, State, Student } from "../types";
import { Safe, h } from "../ui/h";
import { fullName } from "../logic/summary";
import { aliasOf, hasMediaConsent } from "../logic/consent";

export interface Ctx {
  state: State;
  data: Dataset;
  me: Person;
  today: string;
  lang: Lang;
}
export type View = (c: Ctx, params: string[]) => Safe;

export const studentHref = (id: string, tab = "") => `#student-${id}${tab ? `-${tab}` : ""}`;
export const studentLink = (s: Student, tab = "") => h`<a href="${studentHref(s.id, tab)}">${fullName(s)}</a>`;
export const displayName = (s: Student, lang: Lang) => (lang === "ar" && s.nameAr ? s.nameAr : fullName(s));
export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const initials = (s: Student) => `${s.given[0]}${s.family.replace(/^Al /, "")[0]}`.toUpperCase();

/** What this viewer sees for a student: leaders see a stable alias when the child has no media consent. */
export const shown = (c: Ctx, s: Student, bare = false): string => {
  const hide = c.me.role === "leader" && !hasMediaConsent(c.data, s);
  return hide ? (bare ? aliasOf(s.id) : aliasOf(s.id)) : fullName(s);
};
export const hidden = (c: Ctx, s: Student) => c.me.role === "leader" && !hasMediaConsent(c.data, s);
