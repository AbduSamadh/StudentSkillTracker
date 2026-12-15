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

# Decisions (Phase 2 and review fixes)

- **Phone chrome** is one 30 px demo line (the whole bar opens the full note), a one-row top bar (mark, compact persona select, "Demo" button) and a one-line scenario strip: about 130 px with a scenario running. Scenarios, Outbox, Simulate no signal and Reset live in the Demo sheet. The language chips sit above the page on phones.
- **Arabic mode** translates the demo bar, top bar buttons and footer, puts the whole page under `dir="rtl"`, and wraps squad names in `<bdi>`. The scenario coach strip stays English: it is for the presenter, not the parent.
- **Persona select** reads "Name · Role" with a short role and is not truncated on laptops.
- **Offline queue.** With "Simulate no signal" on, attendance registers and recorded skills wait in an on-device queue (in order, each with an idempotency key). Nothing is applied until sync, so readiness does not change while offline. Syncing applies them in order and records every key in a ledger, so replaying a key does nothing. Other actions (approve, results and so on) apply immediately even offline.
- **A register** for a squad and date replaces the earlier one, using today's planned session when there is one.
- **Dealt-with flags** stay quiet for 30 days unless they are cleared and raised again; Check again now re-runs the rules.
- **Students to check on is scoped to the teacher's squads**, so Sara sees Yousef and Daniel sees Aarav. Admin and leader see both. T8 is walked as Sara.
- **T10 (message drafting)** is built now because it was asked for: a compose wizard with a live check, drafts waiting for an approver, and personal handoffs for negative types. Preview, release and delivery are still the families build.
- **Competition decline** removes the suggestion. Declined suggestions are not kept.
- **Squad withdraw** keeps the student's record and results; they leave readiness and the squad list.

# Decisions (Phase 2 review fixes and Phase 3)

- **Emergency broadcast is leader-only**, as in SPEC and `permissions.py` (the brief said admin). It skips quiet hours and the weekly cap and nothing else: no contact on file and withdrawn consent still block, and the preview and confirm step name who will not be reached.
- **Gate order per family:** no contact, consent withdrawn, category opted out, weekly cap, quiet hours. The cap counts messages sent to that guardian in the last 7 days (emergency not counted). A guardian's own quiet hours override the school's. The release screen has a "Now (08:30) / Tonight 21:15" switch so quiet hours can be shown without waiting.
- **Seeded so every reason shows:** one family at the cap, Mariam Al Falasi one message away, one withdrawn consent, one opted out of logistics, and one with no contact on file (Robotics B).
- **Preview is a step.** An approver confirms the preview before Release unlocks; the confirm sheet names the counts; the releaser's name is recorded. Teachers can only draft.
- **Bad news about one student** is a handoff, by template type and by wording (concern, missed, behind, not ready and similar) when the audience is one student. A squad-wide message is never judged by tone.
- **Templates in the compose list:** Event reminder and Kit list both use the logistics template; Progress note includes only approved notes. There are still 9 templates. The latest approved version is the one used.
- **Pseudonymisation** is a stable alias (`Student 7F3A`, from a hash of the child's id), the same on every screen and in every file. Leaders see it in the students list, profile, squads, flags, event lists and Activity log; searching for the real name finds nothing. Admins and teachers still see names because they need them to work. Generated text uses `Student 7F3A (no media consent)`.
- **A ninth persona, Carmen Garcia (Leen's parent)**, was added so rule 12 can show the parent portal working while Leen's student portal is closed.
- **Parent home** is a children switcher with one calm panel per child and no percentages. The progress story is built for the child's highest-tier upcoming event, and "what to bring" appears once a logistics message for the next event has been released.
- **"Suggest a skill"** is the old self-assessment with a required evidence note, shown to the coach as "From student". Aarav's coach is Daniel, so it appears for Daniel.
- **Downloads** use the platform when present and an `<a download>` link otherwise. The CSV has a UTF-8 byte order mark, and students without media consent appear under their alias.
