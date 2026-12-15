# Decisions (Phase 1)

- **Senior four gap shape.** Rule 3 says "unblocks" needs no other essential gap. With two essential gaps, closing one could never unblock anyone, so the story could not say "closing this unblocks four". In the seed, `ROBO.CTRL.01` is essential and missing; `ROBO.CTRL.05` is weighted 3 but not essential for the qualifier (the Final makes it essential at Advanced) and the four hold it one level short. Result: gap list says closing `ROBO.CTRL.01` makes four ready; cluster says "2 skills away".
- **Default threshold is 80%** (SPEC rule 1), not the backend's 0.65.
- **Hamda** holds `ROBO.CTRL.05` at Advanced, so the Final shows one essential gap (`ROBO.CTRL.02`): 89%, still "Not ready, whatever the score".
- **Dates.** Added a 7th competition (School Coding Sprint, +9 days) and moved the AI Award and Design Sprint to +24 days so the next 30 days has three events and AI Lab is still double-booked. An eighth competition is "proposed" by Daniel (for A4). Exam windows are "Term 2 assessments" and mocks.
- **Students are Years 6 to 13**, 160 on roll, 27% with Arabic spellings, 15.6% without media consent (Yousef is one, on purpose).
- **Leader sees "Students to check on" withheld** (3 open flags is under the cell minimum of 5). The list is still open to leaders.
- **Teachers only open students in their own squads**; others show a "not in your squads" state.
- **Nav is a left column of grouped pills on laptops** (15 pills do not fit one row), and a bottom bar on phones. Same groups as `Layout.tsx`.
- **Build output.** `dist/skills-tracker.html` starts at `<title>` for the host. `dist/skills-tracker.preview.html` adds doctype, charset and viewport; the smoke test and local opening use it. The smoke test stubs Google Fonts (set `SMOKE_FONTS=1` to try real ones), so screenshots use fallback fonts.
- **Unbuilt screens** show an explained placeholder naming the build that delivers them; every nav item and all 31 scenarios are listed and startable.
- **Extras built early:** travel-consent dialog (P2), student self-assessment (S1), Activity log view with search.
- **State** is stored whole in localStorage (about 400 KB) with a debounced write and an in-memory fallback; one undo step.
