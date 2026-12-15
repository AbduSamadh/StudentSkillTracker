/** First-visit welcome: remembered in localStorage when it works, in memory when it does not. */
const KEY = "stem-skills-tracker-demo-welcome";
let mem = false;
export function seenWelcome(): boolean {
  if (mem) return true;
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}
export function markWelcome(): void {
  mem = true;
  try { localStorage.setItem(KEY, "1"); } catch { /* private window: the in-memory flag still holds for this visit */ }
}
