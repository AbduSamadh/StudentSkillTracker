# Skills Tracker working model: build spec

Owner: abd (product owner). Advisor and reviewer: the main Claude session (Opus). Builder: a Sonnet agent.
This file is the source of truth. If something here is unclear, choose the option that keeps the model
honest and simple, write the choice in `demo/DECISIONS.md`, and carry on.

## 1. What we are building

A self-contained, clickable working model of the school STEM Competition & Skills Tracker. It runs entirely
in the browser on sample data (a fictional school), and nothing leaves the page. It will be hosted as one web
page that abd opens and shows to teachers, leaders and parents. They should be able to walk every real
scenario, as every role, and generate every report in full detail.

It reuses the design language and philosophy of abd's Lab Booking app (`/home/user/abdusamadh/sunmarke-school-lab-booking-tracker`,
read `docs/PLAN.md` § "UI/UX design" and `apps/web/app/sunlit.css`, `packages/ui-tokens/tokens.css`,
`apps/demo/`). It must not reuse that app's brand colours, logos, fonts or the Sunmarke name. It has its own
palette (section 3), but the same way of working: warm paper, one action colour, one decorative highlight,
one colour per category used everywhere, display type, real copy, explained states.

The behaviour comes from the real platform in this repository. Port the rules, don't invent new ones:

| Rule | Reference implementation |
|---|---|
| Readiness and gap list | `backend/app/services/readiness.py` |
| Recommendations (recommended / almost / not) | `backend/app/services/recommendations.py` |
| Flags (plateau, stretch, attendance) | `backend/app/services/flags.py` |
| Performance index | `backend/app/services/performance.py` |
| Clash detection | `backend/app/services/clashes.py` |
| Progress-note sentences | `backend/app/services/insights.py` |
| Suppression of small numbers | `backend/app/services/reporting/suppression.py` |
| Report contents | `backend/app/services/reporting/builders.py` |
| Messaging gate, quiet hours, caps, channels | `backend/app/services/messaging/*.py`, `backend/app/services/channels.py` |
| Consent | `backend/app/services/consent.py` |
| Subject access export | `backend/app/services/sar.py` |
| Demo story and people | `backend/app/seed/demo.py` |
| Skills taxonomy (165 skills, EN/AR labels, framework refs) | `backend/app/seed/data/skills_taxonomy.csv`: embed the real file |
| Wording (EN and AR) | `frontend/src/i18n/en.ts` and `ar.ts`: reuse the plain-language copy |
| Capability matrix (who can do what) | `backend/app/permissions.py` |

## 2. Hosting constraints (claude.ai Artifact page)

The page is published with the Artifact tool. These are hard rules:

- **One HTML file**, everything inline: CSS, JS, data, SVG icons. Build it with esbuild from TypeScript sources
  into `demo/dist/skills-tracker.html` (same approach as the lab booking `apps/demo/build.mjs`). Keep the
  rendered file under 3 MB.
- The page starts with `<title>STEM skills tracker</title>`, then
  `<meta name="claude:search" content="...">` (2–4 plain sentences on what the page is and does, under
  600 characters), then `<meta name="claude:viewport-fit-sides" content="cover">`. The published wrapper adds
  doctype, charset and viewport, so the source file starts at `<title>`.
- Stylesheets only from `fonts.googleapis.com`. No external scripts at all: jsPDF `2.5.1` and
  jspdf-autotable `3.8.2` come from npm (exact pins) and are bundled into the single file, with jsPDF's
  optional `html2canvas`, `dompurify` and `canvg` imports stubbed out (we never call `doc.html()`).
  (Changed in phase 4: a CDN script cannot be checked from the build container, and a page shown to
  others should not depend on a network call at the moment someone clicks PDF.) Everything is bundled.
- The sandbox ignores `alert`, `confirm`, `prompt`, `window.print()`, `<a download>` and `window.open`.
  Build confirmations into the page (dialogs). Never call those APIs inside claude.ai.
- **Downloads** go through the platform: `const dl = await window.claude?.use?.("downloads")`, then
  `await dl.save({ filename, data })` from the click handler. Allowed extensions include `csv pdf html json txt`.
  Handle rejection (`declined`, `rate_limited`, `unavailable`, ...) with a quiet toast, never retry automatically.
  If `window.claude` does not exist (the same file opened from disk or another host), fall back to a Blob +
  `<a download>` link. If `use("downloads")` resolves `null`, hide the download buttons and say the report
  can still be read on screen.
- State lives in `localStorage` under one key, wrapped in try/catch, with an in-memory fallback. It is one
  viewer's private sandbox: every viewer starts from the same seed. A visible **Reset demo** restores it.
- Theme comes from the host: `:root[data-theme="dark"]`, `:root[data-theme="light"]`, or nothing (then
  `prefers-color-scheme`). Support all three. **No theme toggle.** Body has an explicit background.
- Works at 400 px wide and at about 700 px beside a chat, with no sideways page scroll. Side gutter:
  `padding-left: max(5vw, 16px, env(safe-area-inset-left, 0px))` (same on the right). `min-width: 0` on grid
  and flex children with text. Every wide table sits in an `overflow-x: auto` wrapper or uses the `.stack`
  pattern on phones. Sticky header uses `top: env(safe-area-inset-top, 0px)`.
- Hash routes only for views worth linking, letters, digits and hyphens: `#home`, `#students`, `#student-<id>`,
  `#squad-<id>`, `#reports`, `#report-<type>` and similar. Never `#settings`; use `#school-setup`.
- Values from data are text: use `textContent` or escape `& < > " '` before they join an HTML string.
- 44 px touch targets, 16 px inputs, visible focus, stable ids on form controls, everything usable by keyboard.
- Motion only to explain a change (150–240 ms), all of it off under `prefers-reduced-motion`.

## 3. Design language ("Spark"), new brand

### Philosophy (carry over from Lab Booking)

- The first screen for each role is the work, not a marketing page. A teacher lands on what needs doing.
- The school metaphor leads: registers, report cards, timetables, gap lists. Use tables, lists and timelines,
  not generic card grids.
- One action colour (accent). One decorative highlight (spark) that never carries meaning. One colour per
  skill domain, used the same way in chips, charts, lists and reports.
- Every unavailable or blocked state explains why and offers the next step ("Held until 07:00 — quiet hours",
  "Withheld: fewer than 5 students").
- Status is never colour alone: always an icon or text as well.
- Real copy for teachers and parents in plain words: "Take attendance for Robotics A", never
  "Unlock your learning journey". Reuse `frontend/src/i18n/en.ts` wording.
- No gradients, glass, glow, emoji, sparkle icons in the UI, stock illustrations or "Welcome back!" banners.
  Flat decorative shapes (circles, a ring, a dot grid) are allowed in heroes and empty states only.
- One icon set (Lucide, bundled from the `lucide` npm package), always next to a text label.
- Designed empty, loading and error states on every screen.
- WCAG 2.2 AA: 4.5:1 for text (checked below), status never colour alone, full keyboard use, labelled controls.

### Tokens (put them in `src/tokens.css`; use only these)

```css
:root {
  color-scheme: light;
  --font-display: "Unbounded", "Lexend", system-ui, sans-serif;   /* h1/h2, big numbers, wordmark */
  --font-sans: "Lexend", system-ui, -apple-system, "Segoe UI", sans-serif; /* body */
  --font-accent: "Saira Semi Condensed", "Lexend", system-ui, sans-serif;  /* eyebrows, tags, table heads, nav */
  --font-ar: "Noto Kufi Arabic", "Lexend", system-ui, sans-serif;           /* everything when lang=ar */
  --fs-sm: 14px; --fs-md: 16px; --fs-lg: 20px; --fs-xl: 32px;

  --bg: #f6f4ef; --surface: #ffffff; --surface-2: #f1eee7; --line: #e5e0d6; --line-strong: #c4bcad;
  --text: #1a1c1b; --text-2: #545a57; --text-3: #5f675f;

  --accent: #0b5c52; --accent-hover: #08473f; --accent-soft: #e2f1ed; --on-accent: #ffffff;  /* jade: actions */
  --spark: #ff7a45; --spark-soft: #ffe6da; --spark-ink: #7a2e0c;                              /* decorative only */

  --ok: #17703f; --ok-soft: #e2f4e8; --warn: #8a5300; --warn-soft: #fcefd6; --bad: #b42318; --bad-soft: #fde7e4;

  /* skill domains, in this fixed order (validated: CVD-safe adjacent, normal-vision ≥ 20.5).
     Four sit below 3:1 on white, so a domain colour is never shown without its name next to it. */
  --d-coding: #257de0; --d-robotics: #f47230; --d-ai: #00b894; --d-engineering: #f2a600;
  --d-design: #ee7fac; --d-science: #008a17; --d-collaboration: #6a4ce2;

  /* levels 1–4 (ordinal, one hue, validated): Emerging, Developing, Secure, Advanced */
  --lv-1: #6cc0ae; --lv-2: #2f9985; --lv-3: #137364; --lv-4: #0a4f46;

  --radius: 12px; --radius-sm: 8px; --focus: 0 0 0 3px #ffbf47;
  --shadow: 0 1px 2px rgba(26, 28, 27, .05), 0 4px 14px -6px rgba(26, 28, 27, .10);
  --dur: 180ms; --spring: cubic-bezier(.34, 1.4, .64, 1);
}
/* dark: same idea at night. Declare under BOTH selectors below. */
/* @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ... } }  and  :root[data-theme="dark"] { ... } */
/* --bg:#0e1513; --surface:#16201d; --surface-2:#1d2a26; --line:#2a3833; --line-strong:#43564f;
   --text:#eef2ef; --text-2:#c0c9c4; --text-3:#9aa59f;
   --accent:#72d1bd; --accent-hover:#98e0d0; --accent-soft:#173a33; --on-accent:#062d27;
   --spark:#ff8f63; --spark-soft:#3a2218; --spark-ink:#ffb393;
   --ok:#6fd69a; --ok-soft:#173325; --warn:#f0bb62; --warn-soft:#3a2d16; --bad:#ff9a8f; --bad-soft:#3e1f1c;
   --d-coding:#338ced; --d-robotics:#e76624; --d-ai:#00a888; --d-engineering:#d28e05;
   --d-design:#e24d8b; --d-science:#0aac23; --d-collaboration:#9887ef;
   --lv-1:#1c5a50; --lv-2:#24806f; --lv-3:#3fb09a; --lv-4:#8fe0cf;
   --shadow: 0 1px 2px rgba(0,0,0,.3); color-scheme: dark; */
@media (prefers-reduced-motion: reduce) { :root { --dur: 0ms; } }
```

Fonts (one Google Fonts link): Unbounded 500–700, Lexend 400–700, Saira Semi Condensed 500–600,
Noto Kufi Arabic 400–700. Tabular figures (`font-variant-numeric: tabular-nums`) for every number column.

### Signature pieces (the Lab Booking moves, re-branded)

- **Wordmark**: a small rounded-square mark in `--accent` with a four-point spark in `--spark`, then
  "Skills Tracker" in the display font, then the school name in `--text-2` after a thin divider.
- **Eyebrow**: accent font, uppercase, `letter-spacing: .06em`, 13 px, preceded by a 10 px spark dot with a
  soft ring (the lab booking `.eyebrow` with `--spark`).
- **Highlighter** `.hl`: a skewed spark-coloured band behind one or two words of a page title (55 % opacity
  light, 35 % dark). Decorative, at most once per screen.
- **Hero panel** at the top of each role's home: surface card, radius 18 px, two flat decorative shapes
  clipped inside (a spark-tinted circle top right, an accent ring lower down). No hero on other pages.
- **Faint dot-grid page background**: `radial-gradient` 1 px dots at 22 px, 9 % of text colour, not on print.
- **Pill nav**: rounded pills, current page is inverted (`--text` background, `--bg` text) with its icon in
  `--spark`. Counts in small spark pills.
- **Domain chip**: tinted square icon (domain colour at 14 % on surface, icon in the domain colour) plus the
  domain name. Lists of skills carry a 4 px domain-colour left edge.
- **Level pill**: four small squares, filled up to the level in `--lv-n`, plus the level word
  ("Secure"). Never the colour alone.
- **KPI tiles**: tinted icon square, big display-font number, label in the accent font, base and caption below.
- **Readiness meter**: a 10 px rounded bar in `--accent` on `--surface-2` with a 2 px threshold tick, value as
  text beside it.
- Hover: cards lift 1–2 px; icons in chips tilt slightly; free/actionable rows get a domain-colour inset edge.
- Dialog sheets for forms (side sheet on desktop, bottom sheet on phone), toasts for confirmations with
  **Undo** where the action can be undone.

## 4. Architecture

```
demo/
  SPEC.md  DECISIONS.md  CHANGELOG.md
  package.json            esbuild, typescript, lucide (exact versions), no frameworks
  build.mjs               bundles src/main.ts, inlines CSS, the taxonomy CSV and the HTML shell → dist/skills-tracker.html
  src/
    index.html            shell with __CSS__ and __JS__ placeholders, starts at <title>
    tokens.css  app.css   tokens, then components
    main.ts               boot, router, persona switch
    store.ts              state, localStorage with fallback, reset, audit and outbox helpers, undo
    seed/                 deterministic seed (seeded PRNG, fixed DEMO_TODAY) built on the real taxonomy
    logic/                pure functions: readiness, recommendations, flags, performance, clashes,
                          suppression, messaging gate, consent, insights, reports data. No DOM.
    ui/                   small render helpers (h(), escape, icons, components)
    views/                one file per screen
    reports/              report builders (data → model), renderers (screen, HTML file, PDF, CSV)
  test/                   node --test (run TypeScript via esbuild or --experimental-strip-types)
  e2e/smoke.mjs           playwright-core walk of every scenario against dist/, on desktop and 390 px phone
```

- No framework. Plain TypeScript with string templates and small helpers is fine; keep each view under ~400 lines.
- `DEMO_TODAY` is fixed: **Tuesday 15 December 2026**, Asia/Dubai, 24-hour times. The demo bar says
  "Demo date: Tue 15 Dec 2026". Season 2026–27 runs Sep–Jul; season 2025–26 exists for year-on-year.
- Everything the app "sends" (email, WhatsApp, SMS, portal messages, calendar links) goes into an **Outbox**
  drawer instead, with channel, recipient, language, status and the full text.
- Every action and every read of a student record appends to the **Activity log** (actor, action, subject, time).

### Commands (all must pass before handing back)

```
cd demo && npm install && npm run build && npm test && npm run smoke
```

`npm run smoke` launches Chromium (`executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux/chrome'`
or whatever `ls /opt/pw-browsers` shows) on `file://…/dist/skills-tracker.html`, walks the scenario list,
fails on any console error or page error, checks no horizontal overflow at 390 px, and saves screenshots to
`demo/e2e/shots/` (gitignored).

## 5. People and data (port the story from `backend/app/seed/demo.py`)

School: **Falcon Heights Academy (demo)**, school code `demo`. All names fictional. About 160 students on roll in
Years 6–13 (about 25 % with Arabic names and an Arabic spelling), about 48 of them in the programme.

Personas in the "Viewing as" switcher (top bar), each with a role tag:

| Persona | Role | Notes |
|---|---|---|
| Sara Haddad | Teacher / coach | Robotics A (Senior) and Robotics B (Junior) |
| Daniel Okafor | Teacher / coach | Code Club and AI Lab |
| Priya Nair | Teacher (Science) **and parent** | one login, two roles: Science Fair team + her own child's portal |
| Omar Khalil | Programme admin | releases messages, imports, kit, budget lines, templates |
| Dr Mariam Al Suwaidi | School leader | six numbers, approves spend, emergency broadcast, reports |
| Mariam Al Falasi | Parent (Arabic-speaking) | children Hamda (Y9) and Saeed (Y6); portal opens in Arabic |
| Aarav Sharma | Student, Year 10 | student portal |
| Leen Garcia | Student, Year 8 | portal closed: "The student portal opens in Year 9" |

Story beats that must exist in the seed (each one powers a scenario):

1. **Hamda Al Falasi** moved from Developing to Secure on nested loops this half-term; strong elsewhere but
   missing a core control skill for the Gulf Robotics National Final, so her readiness trace shows exactly why.
2. **Four seniors** in Robotics A meet every qualifier requirement except the same two core control skills:
   the shared gap list says "closing this unblocks four students".
3. **Yousef Al Mansoori**: plateau flag (attending and competing, no new verified award in 90+ days).
4. **Aarav Sharma**: stretch flag (Advanced on everything the Young Coders Cup asks for).
5. An **attendance concern** that can only go to parents by hand (negative message → personal handoff).
6. A competition edition that **clashes with an exam window** and another that double-books AI Lab students.
7. **Two budget lines** waiting for the leader's approval; one approved line already over its plan.
8. A **self-assessment** by Aarav waiting for a teacher's countersign; 15+ rubric-proposed awards waiting.
9. A result with **field size missing** (flagged, excluded from the performance index).
10. Some families **opted out** of "celebration" messages; one guardian **withdrew communications consent**
    after a message was scheduled (the send must show "Blocked — consent withdrawn").
11. Hamda has a **pending travel consent** request for the National Final.
12. Around **15 % of students have no media consent**: they are pseudonymised in every generated report and file.
13. Last season had fewer participants (year-on-year shows growth).
14. Some groups are small (e.g. Year 13 girls in AI): reports must **withhold** them with the reason.

Data volumes: 5 squads, ~7 competitions with ~9 editions across tiers (school, inter-school, emirate, national,
international), ~600 verified awards over two seasons, ~60 training sessions with attendance, ~30 results,
~20 kit assets with loans, ~15 budget lines, 9 message templates (one new version in draft), message history
with delivery logs, ~25 draft progress notes, ~40 audit entries. Dates relative to DEMO_TODAY so the
"next 30 days" and "this half-term" windows always have content.

## 6. Screens and scenarios

Top bar: wordmark, "Viewing as" select (persona name + role), a **Scenarios** button (opens the guided list),
**Outbox** button with unread count, **Reset demo**. Demo bar above it (spark-soft background):
"Working model with sample data. Everything stays in this browser. Demo date: Tue 15 Dec 2026."
Language switch EN/العربية appears for parent and student personas (and in the parent portal of Priya).
Pill nav grouped by purpose, showing only what the persona can use (port the nav groups from
`frontend/src/components/Layout.tsx`: Record, Students and squads, Competitions, Parents, Programme,
School setup). On phones the nav collapses to a bottom bar with Home + 3 everyday items + Menu.

### Scenarios drawer (this is how abd presents it)

A list of numbered scenarios grouped by role. Each has a title, one sentence on what it shows, and **Start**,
which switches persona, navigates, and shows a small coach-mark strip at the top of the page with the steps
("1 Pick Robotics A · 2 Mark Leen absent · 3 Save") and **Done / Next scenario**. Ticks are remembered.
Scenarios (all must be walkable end to end):

Teacher (Sara or Daniel)
- T1 Start of day: home shows what needs attention, squads with next event.
- T2 Take attendance for Robotics A, mark one absent and one late, save. Then turn on **Simulate no signal**,
  take another register, see "Saved on this device — will sync", turn signal back on, watch it sync (outbox
  of pending writes with counts, no duplicates).
- T3 Record a skill: pick a skill by everyday words, level with plain descriptions, tap students, save.
  The student's readiness updates and the Activity log records it.
- T4 Approve skills: batch-approve rubric suggestions, change one level, reject one, countersign Aarav's
  self-assessment.
- T5 Record a competition result with rubric scores: high criteria create proposed skills; leave field size
  empty and see the data-quality flag.
- T6 Squad readiness: Robotics A for the qualifier — ready n of m, per-student meters, **shared gap list
  ranked by how many students closing it would make ready**, clusters "2 skills away", suggested session focus.
- T7 Student profile for Hamda: skills by domain with evidence and verifier, **Why this score** trace with
  formula `Σ w·min(earned/required, 1) / Σ w`, every line naming the award behind it, gap list.
- T8 Students to check on: Yousef (plateau) and Aarav (stretch) with the rule and facts; mark one dealt with.
- T9 Progress notes: write notes for this half-term, edit one, approve, don't use another.
- T10 Write a parent message (logistics for the qualifier): pick type, squad, competition, fill meeting time and
  what to bring, save and check — it waits for an approver. Try an attendance concern: it becomes
  "prepare for personal sending".
- T11 Suggest a competition (goes to the admin as proposed); request kit for an event.

Programme admin (Omar)
- A1 Release a parent message: preview with real families — families count, opted out, one away from the weekly
  cap, quiet hours, would-be status per family — then release with own name recorded; delivery log shows
  WhatsApp → email fallback, delivered, opened, held for quiet hours, blocked by consent withdrawal.
  Export the delivery log as CSV.
- A2 Approve a new template version and see it used.
- A3 Import students from a CSV: use the built-in sample file (or upload one), preview the diff (new,
  updated, leavers, guardian changes, 1 row with errors), fix the mapping, apply. Matched on school ID, never name.
- A4 Competitions: approve Daniel's suggested competition, add an edition, set skill requirements (pick skills by
  name, level, weight, essential), see clashes (exam window, double-booked squad) and the eligible list.
- A5 Equipment: issue kit for an event, return it with condition "needs repair", see reorder and service flags.
- A6 Budget: add a line, see it waiting for the leader.
- A7 School setup: users and roles, settings (readiness threshold, plateau window, quiet hours, weekly cap,
  suppression minimums that cannot go below 20 % base / 5 cell), Activity log with filters.

School leader (Dr Mariam)
- L1 Home: the **six numbers** (participation vs roll, skills coverage, spend vs budget, competitions in next
  30 days, students to check on, year-on-year), each with its base and one line saying what it means; small
  numbers withheld with the reason. Fits one screen on a laptop.
- L2 Approve or reject the two budget lines with a note.
- L3 Emergency broadcast: reason (logged, ≥ 10 characters), EN and AR text, whole school or chosen squads,
  preview, send; it bypasses quiet hours and the weekly cap only.
- L4 Generate every report (section 7) and download it.
- L5 Subject access export for one student: everything held, as a JSON file, with the time it took.

Parent (Mariam Al Falasi, Arabic by default; Priya in English)
- P1 Home: a card per child (next event, anything needing a reply, skills confirmed); unread messages.
- P2 Give travel consent for the National Final (it disappears from "Needs your reply" and the teacher sees it).
- P3 Withdraw media consent for Saeed: the next generated report pseudonymises him (show it).
- P4 Messages inbox in Arabic, open one (marked read in the delivery log).
- P5 Contact preferences: channel, language, stop "celebration" messages.
- P6 Switch to English and back; the whole portal is RTL in Arabic.

Student
- S1 Aarav: my skills (parent-friendly labels), competitions I'm ready for, nearly there, record a
  self-assessment (appears in the teacher's Approve skills).
- S2 Leen (Year 8): portal closed message.

## 7. Reports (the nitty-gritty)

A **Reports** page lists every report the persona may run, each with: what it contains, who it is for
(role names, translated), parameters (squad / student / season / language), and three buttons:
**View** (in-page report viewer), **PDF**, **CSV**; plus **HTML** (a standalone, print-ready file) in the
viewer. Below: "Your files" with every generated file, when, parameters, size and re-download.

The in-page viewer shows the report as a paper-like A4 sheet (white surface even in dark mode, 24 mm margins
scaled), so what you see is what the PDF contains. Every report has: title, school, parameters, generated by,
generated at (demo time), data as-of, a **Measured vs worked out** key, a **Withheld figures** appendix
(every withheld number with its reason — never silently dropped), a **Pseudonymised** note when it applies,
and page numbers "Page n of N" in PDF.

| # | Report | Audience | Contents (all sections required) |
|---|---|---|---|
| 1 | Student profile | parent, student, coach | header (year, squads); skills by domain with level, parent-friendly label, evidence source, verifier, date (measured); readiness for each targeted edition with the formula and gap list (worked out); competition history with placement "n of field", performance index, awards; attendance rate with base; goals; next steps (recommendations with checks). **English or Arabic** (HTML in either; PDF in English, with a line saying the Arabic version is the HTML file). |
| 2 | Squad readiness | coach | per targeted edition: ready n of m; table of students with readiness %, gap count and gaps; shared gap list ranked by "would make ready"; clusters by what is missing; suggested focus for the next sessions; attendance this half-term. |
| 3 | Season review | leader | participation vs roll (with suppression); participants by squad and tier; results table with placements and medals; skills growth: verified awards per month by domain (chart), level moves (Developing→Secure etc.); spend vs budget by category and by edition (planned, actual, variance); year-on-year; highlights written from the data. |
| 4 | Cohort coverage | leader, admin | participation by year group × gender × domain, as counts and % of roll, with cells < 5 and % on base < 20 withheld; "where participation is absent" list; trend vs last season. |
| 5 | Inspection evidence | leader | evidence mapped to inspection strands (innovation and enterprise; learning skills: critical thinking, collaboration, communication, use of technology): per strand count of verified awards, students, domains, two or three anonymised evidence notes, linked competitions; method note on what counts as evidence. |
| 6 | Plateau and stretch | coach, admin | every open flag with student (pseudonymised if no media consent), rule, facts, suggested action; flags resolved this term and by whom. |
| 7 | Kit utilisation | admin | utilisation % by asset and category, idle assets (no loan in 60 days), loans by event, loss or damage by event, reorder and service-due list, upcoming event manifests. |
| 8 | Delivery log | admin, leader | for one message: every family, channel planned and used, status, sent, opened, error (CSV first). |
| 9 | Attendance register | coach | per squad and date range: sessions × students grid (present / late / absent / excused) with rates. |

Suppression (port `suppression.py`): no percentage on a base under 20; any cell under 5 withheld; the
complement of a withheld cell is withheld too; withheld shows "Withheld" plus the reason, in every format.
CSV writes `withheld` and a reason column, never a blank or a zero.

PDF: jsPDF + autotable, A4 portrait, the display font is not embedded (use Helvetica), section headings in the
accent colour, tables with zebra rows and repeated headers, simple vector bar charts drawn with rectangles,
footer with page n of N and "Generated from the working model with sample data".
CSV: UTF-8 with BOM (so Excel shows Arabic), one file per main table, ISO dates.
HTML file: standalone, inline CSS, light theme, `@media print` page breaks, opens in any browser.

Charts follow the dataviz guidance: one message per chart in the title, direct labels, domain colours in the fixed
order with the domain name beside every mark, recessive axes, a "Show table" toggle under each chart, hover
tooltips on screen.

## 8. Rules that must hold (write a unit test for each)

1. Readiness = Σ w · min(earned/required, 1) / Σ w × 100, rounded half-up to a whole number; only verified,
   non-revoked awards count (highest level wins, latest on a tie); an essential (core) requirement below its
   level means "not ready" whatever the score; threshold from settings (default 80 %).
2. Edition requirements = competition requirements overlaid by edition overrides and removals.
3. Shared gaps rank by "unblocks": how many students would cross the threshold (and have no other core gap)
   if that one skill were closed at the required level.
4. Flags: plateau, stretch and attendance exactly as `flags.py` (window from settings, rule text and facts kept).
5. Performance index as `performance.py`; a result without field size is flagged and excluded.
6. Suppression as above, including the complement rule.
7. A student without media consent never appears by name in a generated report or file.
8. A parent message needs a preview, then release by an admin or leader whose name is recorded; teachers can
   only draft. Negative types (attendance concern, non-selection, behaviour note) are never sent by the
   platform: they become personal handoffs that staff mark as sent.
9. Quiet hours hold, weekly cap throttles, category opt-out blocks, withdrawn communications consent blocks the
   next scheduled send; emergency broadcast (leader only) bypasses quiet hours and the cap and nothing else.
10. Channel fallback WhatsApp → email → portal, per guardian preference and contact details.
11. Self-assessments and rubric suggestions are "proposed" and count only after a teacher approves them.
12. Student portal only from Year 9 (setting).
13. Every read of a student record and every change writes an Activity log entry.
14. Offline capture: writes queue in order with idempotency keys; syncing twice creates no duplicates.

## 9. Phases and gates

Each phase ends with: build + unit tests + smoke green, a list of what was built, screenshots, and anything
not done. The advisor reviews and may send fixes before the next phase starts.

| Phase | Builds | Done when |
|---|---|---|
| 1 Foundation | build pipeline, tokens and components (plus a hidden `#design-system` page showing them), shell (top bar, demo bar, persona switch, nav, bottom bar, outbox drawer, scenarios drawer skeleton, reset), seed (all story beats), store, logic modules with tests, home for every persona, students list and student profile with readiness trace | rules 1–7 and 13 tested; T1, T7, L1, P1, S1, S2 walkable |
| 2 Teacher work | attendance (with simulated no-signal and sync), record skills, approve skills, results, squads + squad readiness, students to check on, progress notes, goals, competitions (list, detail, edition, requirements editor, clashes, eligible), suggest competition, kit request | T2–T11 and A4 walkable; rules 3, 5, 11, 14 tested |
| 3 Families and messages | message compose wizard, templates, preview/release gate, delivery simulation and log, personal handoff, emergency broadcast, parent portal in EN/AR with RTL, consents, preferences, inbox, student portal | P1–P6, S1–S2, T10, A1, A2, L3 walkable; rules 8–10, 12 tested |
| 4 Admin and reports | import with sample CSV, equipment, budget, users, settings, activity log, SAR export, the 9 reports in all formats, "Your files", scenarios drawer complete with coach marks | every scenario walkable; every report generates in every format with no console error |
