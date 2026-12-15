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

## Phase 2 fixes and Phase 3: Families and messages
- Fixes: inverted pills keep readable text on hover, skills named the same way in every table and toast, wider level selects, ghost Withdraw buttons, short persona names on phones, "It never counts" wording.
- Messaging: compose by squad, year, event or one family; EN and AR side by side; release gate listing every family with its reason (quiet hours, weekly cap, opted out, consent withdrawn, no contact); preview, confirm and release under the releaser's name; delivery simulation with email fallback; delivery log with filters and CSV; outbox shows what was sent; bad news about one student becomes a handoff.
- Templates page with version approval (A2). Emergency broadcast for the leader with reason, EN and AR text, audience, preview and a confirm step naming the count (L3).
- Parent portal in Arabic and English, full RTL: children switcher, next event and what to bring, calm progress story, consents (travel with who, when and version; withdraw or give media consent with a plain-words explanation), inbox with the original, preferences (language, channel, quiet hours, opt-outs, emergency fixed on).
- Student portal: suggest a skill with evidence; closed portal for Year 8 with who to ask; parent portal still works for Leen's family.
- 70 unit tests (rules 8, 9, 10, 12 and channel fallback added). Smoke: 242 checks on desktop and phone.

## Phase 3 fixes and Phase 4: Admin, reports and the tour
- Fixes: toasts and Undo no longer cross persons; Robotics B alias root cause; delivery log Message column, waiting reasons, next steps and varied failures; Arabic message bodies; phone persona select fits in both directions; empty nav headings hidden; student bottom bar hidden when it has one link.
- Reports: all nine, each as a view, PDF, CSV and standalone HTML, with parameters, who and when, a measured-versus-worked-out key and a withheld-figures appendix. "Your files" lists everything made in the visit with re-download.
- PDF made in the browser with jsPDF and autotable bundled from npm (exact pins). Page n of N footers, repeated table heads, bar charts, ASCII-safe text.
- Import (A3) with a sample file, column mapping, dry run by row and Apply to the Activity log; Equipment (A5); Budget (A6, L2) with a decision note; Users and roles and family contacts; School settings (A7) with floors; Activity log filters and CSV export; Subject access export (L5).
- First-visit welcome sheet with three walks. All 31 scenarios walkable.
- Complement rule applied in the cohort report. 90 unit tests.
