# Changelog

## Phase 1: Foundation
- Build pipeline (esbuild to one inline HTML file), tokens (light and both dark selectors), components, hidden `#design-system` page.
- Shell: demo bar, top bar, persona switch (8), Scenarios drawer (31 scenarios), Outbox drawer, Reset demo, grouped nav, phone bottom bar, hash router, coach-mark strip, language switch for portals.
- Deterministic seed with all 14 story beats; store with localStorage fallback, Activity log, Outbox, undo.
- Logic: readiness (with edition overlay), recommendations, flags, performance index, clashes, suppression, consent and pseudonymisation, insights. 40 unit tests (rules 1 to 7 and 13).
- Screens: home for all personas, students list, student profile (6 tabs, "Why this score"), parent child page, Activity log.
- `npm run smoke` walks T1, T7, L1, P1 (with P2, P6), S1, S2 on desktop and phone.
