# Changelog

## Phase 1: Foundation
- Build pipeline (esbuild to one inline HTML file), tokens (light and both dark selectors), components, hidden `#design-system` page.
- Shell: demo bar, top bar, persona switch (8), Scenarios drawer (31 scenarios), Outbox drawer, Reset demo, grouped nav, phone bottom bar, hash router, coach-mark strip, language switch for portals.
- Deterministic seed with all 14 story beats; store with localStorage fallback, Activity log, Outbox, undo.
- Logic: readiness (with edition overlay), recommendations, flags, performance index, clashes, suppression, consent and pseudonymisation, insights. 40 unit tests (rules 1 to 7 and 13).
- Screens: home for all personas, students list, student profile (6 tabs, "Why this score"), parent child page, Activity log.
- `npm run smoke` walks T1, T7, L1, P1 (with P2, P6), S1, S2 on desktop and phone.

## Phase 2: Teacher work
- Phone chrome cut to about 130 px; Arabic chrome; capitalised bottom-bar labels; persona select no longer truncates; no threshold tick on share bars; relative dates as tags.
- Attendance (steps, offline queue with idempotent sync), Record skills (everyday-word search, readiness before and after), Approve skills (select all, change level, approve or reject with a sticky bar), Competition results (rubric suggestions, data-quality flag), Squads list and page with readiness, shared gaps, clusters and focus, Students to check on (rule, facts, dealt with, check again), Progress notes (write, edit EN/AR, approve, leave out), Goals, Competitions (list, competition and edition pages, requirements editor, clashes, eligible students, suggest and approve, add event, enter squad, kit request), parent message drafting (T10).
- 54 unit tests (rules 1 to 7, 11, 13, 14 and 3, 5 on the new flows). Smoke walks T1 to T11 and A4 plus P1, S1, S2, L1 on desktop and phone: 168 checks.
