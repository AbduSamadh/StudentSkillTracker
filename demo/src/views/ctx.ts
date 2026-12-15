import type { Dataset, Lang, Person, State, Student } from "../types";
import { Safe, h } from "../ui/h";
import { fullName } from "../logic/summary";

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
