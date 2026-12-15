/** Who can do what. Port of backend/app/permissions.py (capability matrix) plus data scoping. */
import type { Dataset, Person, Role, Squad, Student } from "../types";

export type Cap =
  | "view_roster" | "manage_squad_members" | "manage_squads" | "record_results" | "record_attendance" | "verify_skills" | "propose_competition" | "manage_competitions" | "run_readiness"
  | "view_school_analytics" | "draft_messages" | "release_messages" | "approve_templates" | "emergency_broadcast" | "view_inventory" | "request_kit" | "manage_inventory" | "view_budget"
  | "manage_budget" | "approve_spend" | "export_inspection" | "manage_users" | "view_audit_own" | "view_audit_all" | "manage_settings" | "manage_imports" | "manage_consent" | "review_insights"
  | "subject_access_export" | "generate_reports" | "portal_parent" | "portal_student";

const T: Role = "teacher", A: Role = "admin", L: Role = "leader";
export const CAPABILITIES: Record<Cap, Role[]> = {
  view_roster: [T, A, L], manage_squad_members: [T, A], manage_squads: [A], record_results: [T, A], record_attendance: [T, A], verify_skills: [T, A], propose_competition: [T, A], manage_competitions: [A],
  run_readiness: [T, A, L], view_school_analytics: [A, L], draft_messages: [T, A, L], release_messages: [A, L], approve_templates: [A, L], emergency_broadcast: [L], view_inventory: [T, A, L],
  request_kit: [T, A], manage_inventory: [A], view_budget: [A, L], manage_budget: [A], approve_spend: [L], export_inspection: [A, L], manage_users: [L], view_audit_own: [A, L], view_audit_all: [L],
  manage_settings: [A, L], manage_imports: [A], manage_consent: [A], review_insights: [T, A], subject_access_export: [A, L], generate_reports: [T, A, L], portal_parent: ["parent"], portal_student: ["student"],
};

export const can = (p: Person, cap: Cap): boolean => CAPABILITIES[cap].includes(p.role) || (cap === "portal_parent" && !!p.alsoParent);
export const isStaff = (p: Person) => p.role === "teacher" || p.role === "admin" || p.role === "leader";

export const currentSeasonId = (d: Dataset) => d.seasons[d.seasons.length - 1].id;
export const mySquads = (d: Dataset, p: Person): Squad[] => d.squads.filter((s) => s.coachId === p.id && s.seasonId === currentSeasonId(d));
export const squadMembers = (d: Dataset, squadId: string): Student[] => {
  const ids = new Set(d.memberships.filter((m) => m.squadId === squadId && m.status === "active").map((m) => m.studentId));
  return d.students.filter((s) => ids.has(s.id));
};

/** Records this person may open. Out-of-scope records are reported as not found, so nothing is revealed. */
export function scopedStudents(d: Dataset, p: Person): Student[] {
  if (p.role === "admin" || p.role === "leader") return d.students.filter((s) => s.status === "active");
  if (p.role === "teacher") {
    const ids = new Set(mySquads(d, p).flatMap((sq) => squadMembers(d, sq.id).map((s) => s.id)));
    return d.students.filter((s) => ids.has(s.id));
  }
  if (p.role === "parent" || p.alsoParent) return childrenOf(d, p);
  if (p.role === "student") return d.students.filter((s) => s.id === p.studentId);
  return [];
}
export const childrenOf = (d: Dataset, p: Person): Student[] => (p.guardianId ? d.students.filter((s) => s.guardianIds.includes(p.guardianId!)) : []);
export const canOpenStudent = (d: Dataset, p: Person, studentId: string) => (p.role === "teacher" || p.role === "admin" || p.role === "leader") && scopedStudents(d, p).some((s) => s.id === studentId);
export const portalOpen = (d: Dataset, s: Student) => s.year >= d.settings.studentPortalMinYear;
