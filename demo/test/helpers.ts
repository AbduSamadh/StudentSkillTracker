import type { Award, Dataset, Edition, Requirement, Skill } from "../src/types";
import { buildSeed } from "../src/seed/build";

let cached: ReturnType<typeof buildSeed> | null = null;
/** A fresh copy of the seeded school for each test, so tests cannot affect each other. */
export const seed = () => { cached ??= buildSeed(); return structuredClone(cached); };
export const sk = (code: string, domain: Skill["domain"] = "Robotics"): Skill => ({ code, domain, strand: "x", name: code, parentEn: code, parentAr: code, typicalYear: null, refs: [] });
export const aw = (studentId: string, skillCode: string, level: 1 | 2 | 3 | 4, on: string, status: Award["status"] = "verified", id = `${studentId}-${skillCode}-${level}-${on}`): Award =>
  ({ id, studentId, skillCode, level, on, source: "teacher", status, proposedBy: "p-sara", verifiedBy: status === "verified" ? "p-sara" : undefined });
export const rq = (competitionId: string, editionId: string | null, skillCode: string, level: 1 | 2 | 3 | 4, weight: number, core = false, removed = false): Requirement =>
  ({ id: `${competitionId}-${editionId}-${skillCode}`, competitionId, editionId, skillCode, level, weight, core, removed });

/** A tiny dataset: only what readiness needs. */
export function mini(skills: string[], reqs: Requirement[], awards: Award[]): { data: Dataset; edition: Edition } {
  const data = seed().data;
  data.skills = skills.map((c) => sk(c));
  data.requirements = reqs;
  data.awards = awards;
  const edition = { ...data.editions[0], id: "ed-x", competitionId: "c-x" } as Edition;
  data.editions = [edition];
  return { data, edition };
}
