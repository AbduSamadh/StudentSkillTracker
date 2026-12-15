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

# Decisions (Phase 3 fixes and Phase 4)

**Phase 3 review fixes**
- **A toast belongs to its person.** Switching person or scenario step clears the toast and its Undo, and the undo snapshot records who made the change. Undo by anyone else says "There is nothing of yours to undo."
- **Robotics B aliases were a seed accident**, not a code fault: five of nine members happened to have no media consent. Every Robotics B member now has media consent, so the page shows no alias until Saeed's withdrawal, then exactly one, the one his parent was told. The designed pseudonymised student is the attendance-flag student in Science.
- **Delivery log** has a Message column (title and release date), newest message first, a status that is the furthest state reached, a detail that agrees with it, and a next step for every failed or blocked row. Failures vary (mailbox full, address not found, WhatsApp number not registered). The CSV is the rows on screen, and the toast names the filter.
- **Arabic bodies** use the event's Arabic name, a translated venue and kit list, Arabic family-name spellings and full Arabic dates. Latin leftovers sit in `<bdi>` on screen and in Unicode isolates (U+2068 and U+2069) in text and CSV.

**Phase 4**
- **jsPDF 2.5.1 and jspdf-autotable 3.8.2 are bundled from npm** with exact pins. html2canvas, dompurify and canvg are stubbed in `build.mjs` and `test/run.mjs`. The autotable ES build is imported (`jspdf-autotable/es`): the CommonJS build lost its default export inside the bundle. The file grew from 457 KB to about 930 KB.
- **One report model feeds four outputs.** Screen, PDF, CSV and HTML are all made from the same `Report`, so they cannot disagree. The student profile in Arabic is HTML only; its PDF is English with a line saying so.
- **Complement rule in reports.** The cohort report publishes a year total, so if one gender's count is hidden because it is under 5, the other gender's count and share are hidden too, with that reason in the appendix. A test fails if a published total ever lets a hidden count be subtracted.
- **Import is matched on school ID only.** The sample file has a "Class" column that is not recognised, so the page asks you to map it, then shows the dry run with three rows with errors (duplicate ID, year group 14, 31/02/2010). Apply skips error rows and writes one Activity entry with the counts. Leavers are marked left, not deleted.
- **Equipment.** A kit that needs repair, or is already booked over the dates, cannot be issued. Returning kit as "needs repair" changes the asset, so it raises a flag and blocks the next issue.
- **Budget.** Remaining is allocation minus spent minus committed. Lines waiting for the leader count for nothing until approved. A rejection must carry a note.
- **Settings.** Every change is validated and written to the Activity log with old and new values. The suppression floors (20 and 5) cannot be lowered, and the form says why.
- **Roles.** Only the leader changes a role, never their own, and only between staff roles. The programme admin can correct family contact details.
- **Activity log scope.** The leader sees everything. The admin sees their own actions and the teachers'. Leader views of names are redacted to aliases.
- **Subject access export** is a JSON file with the time it took shown on screen. For a leader, a student without media consent is exported under the alias, with name-like text removed.
- **Downloads.** `window.claude.use("downloads")` is asked at the moment of the click. A declined save gives a quiet toast, "Try again in a moment" for rate limits, and nothing is retried. If the capability is null, the buttons are hidden and the page says the report can be read on screen. Without `window.claude` a Blob and `<a download>` is used.
- **Welcome sheet** on a first visit with three walks and "Explore freely". It is remembered in `localStorage` inside try/catch, with an in-memory fallback. It does not open when the address already has a page in it.
- **All 31 scenarios can be walked** from the drawer; the smoke test starts each, steps to the end and marks it done.
