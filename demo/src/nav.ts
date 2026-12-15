/** Navigation per persona. Ports the groups from frontend/src/components/Layout.tsx. */
import type { Dataset, Lang, Person } from "./types";
import { can, type Cap } from "./logic/access";
import type { IconName } from "./ui/icons";
import { t } from "./ui/i18n";
import { attentionFor } from "./logic/summary";

export interface NavItem { route: string; label: string; icon: IconName; count?: number; tab?: boolean; matches?: string[] }
export interface NavGroup { label?: string; items: NavItem[] }

export const FAMILY_ROUTES = ["family", "inbox", "preferences", "consents"];
export const inFamilyView = (me: Person, route: string) => !!me.alsoParent && (FAMILY_ROUTES.includes(route) || route === "child");

export function navFor(me: Person, d: Dataset, route: string, lang: Lang, today: string): NavGroup[] {
  if (me.role === "parent" || me.role === "student" || inFamilyView(me, route)) {
    const parent = me.role === "parent" || me.alsoParent;
    const home = me.alsoParent ? "family" : "home";
    const items: NavItem[] = [];
    if (me.role === "student") items.push({ route: "home", label: t(lang, "nav.mySkills"), icon: "layers", tab: true });
    else items.push({ route: home, label: t(lang, "nav.myChildren"), icon: "home", tab: true, matches: ["child"] }, { route: "inbox", label: t(lang, "nav.inbox"), icon: "inbox", tab: true }, { route: "consents", label: lang === "ar" ? "الموافقات" : "Consents", icon: "shield", tab: true }, { route: "preferences", label: t(lang, "nav.preferences"), icon: "sliders", tab: true });
    if (parent && me.alsoParent) items.push({ route: "home", label: t(lang, "nav.staffView"), icon: "clipboard", tab: true });
    return [{ items }];
  }
  const a = attentionFor(d, me, today);
  const c = (cap: Cap) => can(me, cap);
  const groups: NavGroup[] = [
    { items: [{ route: "home", label: "Home", icon: "home", tab: true, matches: ["home"] }] },
    { label: "Record", items: [
      c("record_attendance") && { route: "attendance", label: "Take attendance", icon: "clipboard", tab: true },
      c("verify_skills") && { route: "record-skills", label: "Record skills", icon: "penLine", tab: true },
      c("verify_skills") && { route: "approve-skills", label: "Approve skills", icon: "badgeCheck", count: a.proposed.length || undefined },
      c("record_results") && { route: "results", label: "Competition results", icon: "medal" },
    ].filter(Boolean) as NavItem[] },
    { label: "Students and squads", items: [
      c("view_roster") && { route: "squads", label: "Squads", icon: "squad", tab: true, matches: ["squad"] },
      c("view_roster") && { route: "students", label: "Students", icon: "grad", matches: ["student"] },
      c("run_readiness") && { route: "flags", label: "Students to check on", icon: "flag", count: a.flags.length || undefined },
    ].filter(Boolean) as NavItem[] },
    { label: "Competitions", items: [
      c("view_roster") && { route: "competitions", label: "Competitions", icon: "trophy" },
      c("view_roster") && { route: "skills", label: "Skills list", icon: "book" },
    ].filter(Boolean) as NavItem[] },
    { label: "Parents", items: [
      c("draft_messages") && { route: "messages", label: "Parent messages", icon: "message", tab: true, count: (me.role === "teacher" ? a.myDrafts.length : a.toRelease.length) || undefined },
      c("review_insights") && { route: "notes", label: "Progress notes", icon: "pen", count: a.notes.length || undefined },
      c("view_school_analytics") && { route: "delivery-log", label: "Delivery log", icon: "list" },
      c("approve_templates") && { route: "templates", label: "Message templates", icon: "file", count: a.templates.length || undefined },
      c("emergency_broadcast") && { route: "emergency", label: "Emergency message", icon: "siren" },
    ].filter(Boolean) as NavItem[] },
    { label: "Programme", items: [
      c("generate_reports") && { route: "reports", label: "Reports", icon: "chart", tab: true },
      c("view_inventory") && { route: "equipment", label: "Equipment", icon: "package" },
      c("view_budget") && { route: "budget", label: "Budget", icon: "wallet", count: me.role === "leader" ? a.spend.length || undefined : undefined },
    ].filter(Boolean) as NavItem[] },
    { label: "School setup", items: [
      c("manage_imports") && { route: "imports", label: "Import students", icon: "upload" },
      (c("manage_users") || c("manage_consent")) && { route: "users", label: "Users and roles", icon: "userCog" },
      c("manage_settings") && { route: "school-setup", label: "School settings", icon: "settings" },
      c("view_audit_own") && { route: "activity", label: "Activity log", icon: "history" },
    ].filter(Boolean) as NavItem[] },
  ];
  if (me.alsoParent) groups.push({ label: "Your family", items: [{ route: "family", label: t(lang, "nav.parentView"), icon: "heart" }] });
  return groups.filter((g) => g.items.length);
}

/** Phone bottom bar: everything when it fits; otherwise Home, three everyday tasks and Menu. */
export function bottomItems(groups: NavGroup[]): { items: NavItem[]; menu: boolean } {
  const all = groups.flatMap((g) => g.items);
  if (all.length <= 5) return { items: all, menu: false };
  return { items: [all[0], ...all.slice(1).filter((n) => n.tab).slice(0, 3)], menu: true };
}
