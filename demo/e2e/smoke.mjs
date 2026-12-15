// Walks scenarios T1, T7, L1, P1, S1 and S2 against dist/ on a desktop and a phone viewport.
// Fails on any console error or page error, and on sideways scroll. Screenshots go to e2e/shots/.
import { chromium } from "playwright-core";
import { readdirSync, existsSync, mkdirSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const page_url = pathToFileURL(join(here, "../dist/skills-tracker.preview.html")).href;
const shots = join(here, "shots");
rmSync(shots, { recursive: true, force: true });
mkdirSync(shots, { recursive: true });

function findChrome() {
  const root = "/opt/pw-browsers";
  for (const d of readdirSync(root).filter((x) => x.startsWith("chromium-")).sort().reverse()) {
    for (const sub of ["chrome-linux64", "chrome-linux"]) {
      const p = join(root, d, sub, "chrome");
      if (existsSync(p)) return p;
    }
  }
  throw new Error("No Chromium found in /opt/pw-browsers");
}

const REAL_FONTS = process.env.SMOKE_FONTS === "1";
const failures = [];
let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) failures.push(msg); };

const browser = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"], proxy: REAL_FONTS && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });

async function walk(label, viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ignoreHTTPSErrors: REAL_FONTS, ...extra });
  if (!REAL_FONTS) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
  if (!extra.welcome) await ctx.addInitScript(() => { try { localStorage.setItem("stem-skills-tracker-demo-welcome", "1"); } catch {} });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  const shot = (name) => page.screenshot({ path: join(shots, `${label}-${name}.png`), fullPage: true });
  const noSideways = async (name) => {
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, iw: window.innerWidth }));
    ok(w.sw <= w.iw && w.bw <= w.iw, `${label}/${name}: sideways scroll (scrollWidth ${w.sw}, body ${w.bw}, viewport ${w.iw})`);
  };
  const phone = viewport.width < 760;
  const demoTool = async (sel) => { if (phone) { await page.click("#btn-demo"); await page.waitForSelector("#sheet[open]"); await page.locator("#sheet " + sel).dispatchEvent("click"); } else await page.click(sel === "[data-act=open-scenarios]" ? "#btn-scenarios" : sel === "[data-act=open-outbox]" ? "#btn-outbox" : "#btn-reset"); };
  const signal = async (off) => {
    if (phone) { await page.click("#btn-demo"); await page.waitForSelector("#nosignal2"); await page.setChecked("#nosignal2", off); await page.keyboard.press("Escape"); }
    else await page.setChecked("#nosignal", off);
    await page.waitForTimeout(80);
  };
  const toastText = async () => (await page.locator("#toast").innerText());
  const start = async (id) => {
    await demoTool("[data-act=open-scenarios]");
    await page.waitForSelector("#sheet[open]");
    await page.locator(`[data-act="start-scn"][data-id="${id}"]`).dispatchEvent("click");
    await sheetClosed();
    await page.waitForTimeout(80);
  };
  const sheetClosed = () => page.waitForFunction(() => !document.getElementById("sheet").open);
  const text = async () => (await page.locator("#view").innerText());

  await page.goto(page_url);
  await page.waitForSelector("#view h1");
  ok((await page.title()) === "STEM skills tracker", `${label}: page title`);
  await noSideways("boot");

  // ---- T1 start of day
  await start("T1");
  let t = await text();
  ok(/What needs doing/.test(t) && /Robotics A/.test(t) && /Robotics B/.test(t), `${label}/T1: home shows attention and squads`);
  ok(/Take attendance for Robotics A/.test(t), `${label}/T1: today's register is listed`);
  ok(await page.locator(".coach").isVisible(), `${label}/T1: coach-mark strip is shown`);
  if (phone) {
    const co = await page.locator(".coach").boundingBox();
    ok(co.y + co.height <= 135, `${label}/T1: phone chrome with the scenario strip is at most 135px (${Math.round(co.y + co.height)})`);
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await noSideways("T1"); await shot("T1-teacher-home");

  // ---- students list
  await page.click('a[href="#students"] >> visible=true').catch(async () => { await page.goto(page_url + "#students"); });
  await page.waitForSelector("#student-rows table");
  await page.fill("#f-q", "Hamda");
  await page.waitForTimeout(100);
  t = await page.locator("#student-rows").innerText();
  ok(/Hamda Al Falasi/.test(t) && !/Yousef/.test(t), `${label}/students: search filters the list`);
  await page.fill("#f-q", "");
  await noSideways("students"); await shot("students");

  // ---- T7 student profile and readiness trace
  await start("T7");
  await page.waitForSelector("#why-h");
  t = await text();
  ok(/Why this score/.test(t) && /ROBO\.CTRL\.02/.test(t) && /Not ready, whatever the score/.test(t), `${label}/T7: trace shows the essential gap`);
  ok(/Σ w·min\(earned\/required, 1\) \/ Σ w/.test(t), `${label}/T7: formula is shown`);
  ok(/Award aw\d+/.test(t), `${label}/T7: lines name their award`);
  await noSideways("T7"); await shot("T7-readiness-trace");
  await page.click('button[data-act="pick-edition"][data-edition="e-grc-cur"]');
  t = await text();
  ok(/Ready: 100%/.test(t), `${label}/T7: the qualifier is ready`);
  await page.click('a[href="#student-st-hamda"]');
  await page.waitForSelector(".d-Robotics");
  await noSideways("T7-skills"); await shot("T7-skills");
  for (const tab of ["next", "history", "goals", "consent"]) {
    await page.click(`.tabs a[href="#student-st-hamda-${tab}"]`);
    await page.waitForTimeout(60);
    await noSideways(`T7-${tab}`);
    if (tab === "next" || tab === "history") await shot(`T7-${tab}`);
  }
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem("stem-skills-tracker-demo-v1") || "{}").activity?.filter((a) => a.action === "Viewed student record" && a.subject === "Hamda Al Falasi").length ?? 0);
  ok(log >= 1, `${label}/T7: reading the profile wrote an Activity log entry (${log})`);

  // ======================================================================== Phase 2
  // ---- T2 attendance, with and without signal
  await start("T2");
  await page.click('[data-act="att-squad"][data-id="sq-roboA"]');
  await page.waitForSelector(".reg-row");
  const rows = page.locator(".reg-row");
  await rows.nth(1).locator('[data-status="absent"]').click();
  await rows.nth(2).locator('[data-status="late"]').click();
  ok(/Not present:\s*2 of 9/.test(await text()), `${label}/T2: counts who is not present`);
  await shot("T2-attendance");
  await page.click("#att-save");
  await page.waitForSelector(".notice.ok");
  ok(/Attendance saved for Robotics A/.test(await text()), `${label}/T2: register saved`);
  await signal(true);
  await page.click('[data-act="att-again"]'); await page.click('[data-act="att-squad"][data-id="sq-roboB"]'); await page.click("#att-save");
  await page.waitForSelector(".notice.warn");
  ok(/Saved on this device — 1 waiting to sync/.test(await text()), `${label}/T2: queued write says so`);
  await page.click('[data-act="att-again"]'); await page.click('[data-act="att-squad"][data-id="sq-roboA"]'); await page.locator(".reg-row").nth(3).locator('[data-status="absent"]').click(); await page.click("#att-save");
  await page.waitForSelector(".notice.warn");
  ok(/2 waiting to sync/.test(await text()), `${label}/T2: two writes waiting`);
  ok(/2 waiting to sync/.test(await page.locator("#sync-pill, #toast").first().innerText().catch(() => "") + await toastText()), `${label}/T2: pill or toast shows the count`);
  await shot("T2-queued");
  await signal(false);
  ok(/Synced 2 changes/.test(await toastText()), `${label}/T2: syncs on reconnect (${await toastText()})`);
  await noSideways("T2");

  // ---- T3 record a skill
  await start("T3");
  await page.fill("#pk-record", "loops");
  await page.click('[data-act="pick-skill"]');
  await page.click('[data-act="rec-squad"][data-id="sq-roboA"]');
  await page.locator('[data-act="rec-tap"]').nth(1).click();
  await page.locator('[data-act="rec-tap"]').nth(2).click();
  await shot("T3-record");
  await page.click("#rec-save");
  await page.waitForSelector("#view >> text=Readiness now");
  ok(/Saved: .*for 2 students/.test(await text()), `${label}/T3: saved for two students`);
  ok(/Undo/.test(await toastText()), `${label}/T3: toast offers Undo`);
  await noSideways("T3");

  // ---- T4 approve skills
  await start("T4");
  const n0 = await page.locator('[data-act="ap-tap"]').count();
  ok(n0 >= 15, `${label}/T4: ${n0} suggestions wait`);
  await page.locator('[data-act="ap-tap"]').first().click();
  await page.click("#ap-reject");
  ok((await page.locator('[data-act="ap-tap"]').count()) === n0 - 1, `${label}/T4: one rejected`);
  await page.locator('select[data-input="aplevel"]').nth(1).selectOption("4");
  await page.click('[data-act="ap-all"]');
  await shot("T4-approve");
  await page.click("#ap-approve");
  ok(/Nothing waiting for approval/.test(await text()), `${label}/T4: all approved`);
  await noSideways("T4");

  // ---- T5 results
  await start("T5");
  await page.click('[data-act="rs-squad"][data-id="sq-roboA"]');
  await page.fill("#rs-pl", "3");
  await page.click('[data-act="rs-more"]');
  await page.fill("#rb-programming", "4");
  await shot("T5-result-form");
  await page.click("#rs-save");
  await page.waitForSelector("#view .notice.warn");
  t = await text();
  ok(/no performance index/i.test(t) && /suggested by the judges/.test(t), `${label}/T5: flag and rubric suggestions`);
  await noSideways("T5"); await shot("T5-result-saved");

  // ---- T6 squad readiness
  await start("T6");
  await page.waitForSelector("#view >> text=Shared gap list");
  await page.click('[data-act="sq-pick"][data-edition="e-grc-cur"]');
  t = await text();
  ok(/Closing this would make 4 ready/.test(t) && /2 skills away/.test(t) && /Suggested focus/.test(t), `${label}/T6: gap list, clusters, focus`);
  await noSideways("T6"); await shot("T6-squad-readiness");
  await page.goto(page_url + "#squads"); await page.waitForSelector("h1");
  ok(/Ready \d of 9/.test(await text()), `${label}/T6: squads list`);

  // ---- T8 flags
  await start("T8");
  ok(/Yousef Al Mansoori/.test(await text()) && /The rule/.test(await text()), `${label}/T8: Yousef's flag with its rule`);
  await shot("T8-flags");
  await page.click('[data-act="flag-resolve"]');
  await page.fill("#fl-note", "Talked to him");
  await page.click('[data-act="flag-resolve-do"]');
  ok(/Dealt with/.test(await text()) && /Talked to him/.test(await text()), `${label}/T8: marked as dealt with`);
  await page.click("#fl-check");
  ok(/Checked 160 students/.test(await page.locator("#fl-status").innerText()), `${label}/T8: checked again`);
  await noSideways("T8");

  // ---- T9 notes
  await start("T9");
  await page.click("#notes-write");
  await page.waitForSelector('[data-act="note-approve"]');
  await page.locator('[data-act="note-edit"]').first().click();
  await page.fill("#ne-en", "Edited note about this half-term.");
  await page.click('[data-act="note-save"]');
  await page.locator('[data-act="note-approve"]').first().click();
  await page.locator('[data-act="note-reject"]').first().click();
  t = await text();
  ok(/Edited note about this half-term/.test(t) && /Approved/.test(t) && /Not used/.test(t), `${label}/T9: edited, approved, left out`);
  await noSideways("T9"); await shot("T9-notes");

  // ---- goals on the profile (Hamda)
  await page.goto(page_url + "#student-st-hamda-goals"); await page.waitForSelector("#goal-add");
  await page.click("#goal-add"); await page.fill("#pk-goal", "teamwork"); await page.click('[data-act="pick-skill"]'); await page.click('[data-act="goal-save"]');
  ok((await page.locator("#view .list > li").count()) >= 2, `${label}/goals: goal added`);
  await page.locator('[data-act="goal-done"]').first().click();
  ok(/Achieved/.test(await text()), `${label}/goals: marked achieved`);

  // ---- T10 parent message
  await start("T10");
  await page.click("#msg-toggle");
  await page.selectOption("#mg-t", "logistics");
  await page.click('[data-act="msg-squad"][data-id="sq-roboA"]');
  await page.waitForSelector("#view .mail");
  t = await text();
  ok(/English/i.test(t) && /العربية/.test(t), `${label}/T10: preview in English and Arabic side by side`);
  await shot("T10-compose");
  await page.click("#msg-save");
  ok(/waits for an approver/i.test(await text()), `${label}/T10: saved as a draft`);
  await page.click("#msg-toggle"); await page.selectOption("#mg-t", "attendance_concern");
  await page.selectOption("#mg-s", { index: 1 }); await page.click("#msg-save");
  ok(/Prepared for personal sending/.test(await text()), `${label}/T10: attendance concern becomes a handoff`);
  await page.click("#msg-toggle"); await page.selectOption("#mg-t", "celebration"); await page.click('[data-act="msg-aud"][data-kind="family"]');
  await page.selectOption("#mg-s", { index: 1 }); await page.fill("#mg-n", "We are concerned that he has missed three sessions"); await page.fill("#mg-na", "x");
  ok(/reads as bad news about one student/.test(await text()), `${label}/T10: bad-news wording is caught`);
  await page.click("#msg-save");
  ok(/bad news about one student/.test(await text()), `${label}/T10: bad-news wording becomes a handoff`);
  await noSideways("T10");

  // ---- T11 suggest a competition and request kit (Daniel)
  await start("T11");
  await page.click("#comp-suggest"); await page.fill("#cs-n", "Inter-school Robotics Showcase"); await page.click('[data-act="comp-save"]');
  await page.waitForSelector("#sheet:not([open])", { state: "attached" }).catch(() => {});
  ok(/Suggested by teachers/.test(await text()), `${label}/T11: suggestion listed`);
  await page.locator(".datecard").first().click();
  await page.waitForSelector("#kit-request");
  await page.click("#kit-request"); await page.fill("#kr-t", "Two laptops for the event"); await page.click('[data-act="kit-save"]');
  ok(/Two laptops for the event/.test(await text()), `${label}/T11: kit request shown on the event`);
  await noSideways("T11"); await shot("T11-edition");

  // ---- A4 competitions (Omar)
  await start("A4");
  ok(/Suggested by teachers/.test(await text()), `${label}/A4: suggestions waiting`);
  await page.locator('[data-act="comp-approve"]').first().click();
  await shot("A4-competitions");
  await page.locator('#view a[href^="#competition-c-"]').first().click();
  await page.waitForSelector("#ed-add");
  await page.click("#ed-add"); await page.fill("#ea-n", "Young Coders Cup 2027"); await page.fill("#ea-s", "2027-02-17"); await page.click('[data-act="ed-save"]');
  await page.waitForSelector("#kit-request");
  await page.selectOption("#ed-sq", { label: "Code Club" }).catch(() => {});
  await page.click('[data-act="ed-enter"]');
  await page.waitForSelector("#view >> text=Exam window");
  ok(/Exam window: Term 2 assessments/.test(await text()), `${label}/A4: exam clash shown`);
  await page.fill('[data-input="skillpick"]', "algorithm");
  await page.locator('[data-act="pick-skill"]').first().click();
  await page.click('[data-act="req-add"]');
  ok(/Added for this event|Changed for this event/.test(await text()), `${label}/A4: requirement added`);
  await noSideways("A4"); await shot("A4-edition");
  await page.goto(page_url + "#edition-e-ai-cur"); await page.waitForSelector("#view >> text=Clashes");
  ok(/entered in two events at once/.test(await text()), `${label}/A4: double booking shown`);

  await page.selectOption("#who", "p-sara");

  // ---- admin desk and activity log
  await page.selectOption("#who", "p-omar");
  await page.waitForSelector("h1");
  t = await text();
  ok(/Programme\s+desk/i.test(t) && /Clashes to sort out/i.test(t), `${label}/admin: home`);
  await noSideways("admin"); await shot("admin-home");
  await page.goto(page_url + "#activity");
  await page.waitForSelector("#log-rows table");
  ok(/Viewed student record/.test(await page.locator("#log-rows").innerText()), `${label}/activity: the read of Hamda's profile is listed`);
  await noSideways("activity"); await shot("activity-log");

  // ---- L1 six numbers
  await start("L1");
  t = await text();
  ok(/Students taking part/i.test(t) && /Skills shown by students/i.test(t) && /Spending/i.test(t) && /Competitions in the next 30 days/i.test(t) && /Students to check on/i.test(t) && /Compared with last year/i.test(t), `${label}/L1: six numbers`);
  ok(/Withheld/.test(t) && /Fewer than 5 students/.test(t), `${label}/L1: small number withheld with the reason`);
  if (viewport.width >= 1200) {
    const box = await page.locator(".leader-kpis").boundingBox();
    ok(box.y + box.height <= viewport.height, `${label}/L1: six numbers fit one screen (bottom ${Math.round(box.y + box.height)} of ${viewport.height})`);
  }
  await noSideways("L1"); await shot("L1-leader-home");
  await page.evaluate(() => window.scrollTo(0, 0));

  // ---- P1 parent, Arabic and RTL
  await start("P1");
  t = await text();
  ok(await page.locator('.app-body[dir="rtl"]').count() === 1, `${label}/P1: the portal is right to left in Arabic`);
  ok(/أبناؤكم/.test(t) && /حمدة الفلاسي/.test(t) && /سعيد الفلاسي/.test(t) && /متمكّن/.test(t) && !/\d+\s?%/.test(t), `${label}/P1: children switcher and a calm narrative with no percentages, in Arabic`);
  ok(/بانتظار ردّكم/.test(t), `${label}/P1: needs-a-reply is shown`);
  await noSideways("P1"); await shot("P1-parent-home-ar");
  await page.click('#view button[data-act="open-consent"]');
  await page.waitForSelector("#sheet[open]");
  await shot("P2-consent-sheet");
  await page.click('button[data-act="consent-yes"]');
  await sheetClosed();
  t = await text();
  ok(/لا شيء بانتظار ردّكم/.test(t), `${label}/P2: the request leaves "needs your reply"`);
  await page.click('button[data-act="lang"][data-lang="en"] >> visible=true');
  t = await text();
  ok(/Your\s+children/.test(t) && await page.locator('.app-body[dir="rtl"]').count() === 0, `${label}/P6: switching to English turns the portal left to right`);
  await shot("P1-parent-home-en");
  await page.click('button[data-act="lang"][data-lang="ar"] >> visible=true');

  // ---- S1 student
  await start("S1");
  t = await text();
  ok(/My\s+skills/.test(t) && /Competitions you are ready for/.test(t) && /Nearly there/.test(t), `${label}/S1: student home`);
  await noSideways("S1"); await shot("S1-student-skills");
  await page.click('button[data-act="open-self-assess"]');
  await page.waitForSelector("#sa-skill");
  await shot("S1-self-assess");
  await page.click('button[data-act="self-save"]');
  ok(/Write what you did as evidence/.test(await page.locator("#sheet").innerText()), `${label}/S1: evidence is required`);
  await page.fill("#sa-note", "I used a pull request for our team repo");
  await page.click('button[data-act="self-save"]');
  await sheetClosed();
  ok(/Waiting for your coach to confirm/i.test(await text()), `${label}/S1: the suggestion waits for a coach`);

  // ---- S2 Leen (Year 8)
  await start("S2");
  t = await text();
  ok(/The student portal opens in\s+Year 9/.test(t), `${label}/S2: portal closed message`);
  await noSideways("S2"); await shot("S2-portal-closed");

  // ======================================================================== Phase 3
  // ---- A2 template, then A1 release gate and delivery log
  await start("A2");
  await page.click("#tpl-approve");
  ok(/Version 2 in use/.test(await text()), `${label}/A2: the new version is approved and in use`);
  await noSideways("A2");
  await start("A1");
  await page.waitForSelector("#gate-rows table");
  t = await text();
  ok(/Consent withdrawn/.test(t) && /No contact on file/.test(t) && /Opted out/.test(t) && /Weekly cap reached/.test(t), `${label}/A1: every blocked row names its reason`);
  ok(/one away from the cap/.test(t), `${label}/A1: one family is one away from the cap`);
  await page.selectOption("#rel-when", "night");
  ok(/held until 07:00/i.test(await text()), `${label}/A1: quiet hours hold messages until 07:00`);
  await page.selectOption("#rel-when", "now");
  ok((await page.locator("#msg-release").isDisabled()), `${label}/A1: release is locked until the preview is confirmed`);
  await noSideways("A1"); await shot("T10-release-gate");
  await page.click("#msg-preview");
  await page.click("#msg-release");
  await page.waitForSelector("#msg-release-do");
  ok(/families will be sent it/.test(await page.locator("#sheet").innerText()), `${label}/A1: confirm names the counts`);
  await page.click("#msg-release-do");
  await page.waitForSelector("#msg-simulate");
  ok(/Released/.test(await text()) && /Omar Khalil/.test(await text()), `${label}/A1: released under Omar's name`);
  await page.click("#msg-simulate");
  ok(/Delivered \d+, opened \d+/.test(await toastText()), `${label}/A1: delivery simulated`);
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#dl-export")]);
  const csvPath = await download.path();
  const csv = (await import("node:fs")).readFileSync(csvPath);
  ok(csv[0] === 0xef && csv[1] === 0xbb && csv[2] === 0xbf && /Message,Family/.test(csv.toString("utf8")), `${label}/A1: CSV has a UTF-8 byte order mark`);
  await page.goto(page_url + "#delivery-log"); await page.waitForSelector("#dl-rows table");
  await page.fill("#dl-q", "Mariam");
  ok(/Mariam Al Falasi/.test(await page.locator("#dl-rows").innerText()), `${label}/A1: delivery log filters`);
  await page.fill("#dl-q", "");
  await noSideways("delivery-log"); await shot("A2-delivery-log");
  await demoTool("[data-act=open-outbox]"); await page.waitForSelector("#sheet[open]");
  ok(!/Nothing sent yet/.test(await page.locator("#sheet").innerText()), `${label}/A1: the outbox shows what was sent`);
  await page.keyboard.press("Escape");

  // ---- L3 emergency broadcast (leader)
  await start("L3");
  await page.fill("#em-r", "short");
  await page.fill("#em-en", "The school bus is delayed."); await page.fill("#em-ar", "تأخّرت حافلة المدرسة.");
  await page.click("#em-ask");
  ok(/at least 10 characters/.test(await page.locator("#em-msg").innerText()), `${label}/L3: reason needs 10 characters`);
  await page.fill("#em-r", "Road closure on the school route");
  await page.click("#em-ask");
  await page.waitForSelector("#em-send");
  ok(/families right now/.test(await page.locator("#sheet").innerText()) && /no contact on file/.test(await page.locator("#sheet").innerText()), `${label}/L3: confirm names the count and who is not reached`);
  await page.click("#em-send");
  await page.waitForSelector("text=Emergency message sent");
  await noSideways("L3"); await shot("L3-emergency");
  await page.selectOption("#who", "p-omar");
  await page.goto(page_url + "#emergency");
  ok(/Only the school leader/.test(await text()), `${label}/L3: the admin cannot send an emergency message`);

  // ---- P2 to P5: parent portal
  await start("P2");
  t = await text();
  ok(await page.locator('.app-body[dir="rtl"]').count() === 1, `${label}/P2: consents page is right to left`);
  ok(/مريم الفلاسي/.test(await text()) && /نسخة النموذج 1/.test(await text()), `${label}/P2: consent records who and the form version`);
  // toasts belong to the person who caused them
  await page.selectOption("#who", "p-sara");
  await page.goto(page_url + "#flags"); await page.waitForSelector("#fl-check");
  await page.click("#fl-check");
  ok(await page.locator("#toast").isVisible(), `${label}: a toast shows after an action`);
  await page.selectOption("#who", "p-falasi");
  ok(await page.locator("#toast").isHidden(), `${label}: switching person clears the toast and its Undo`);
  await page.selectOption("#who", "p-mariam");
  await page.goto(page_url + "#squad-sq-roboB"); await page.waitForSelector("h1");
  const aliasCount = async () => new Set((await text()).match(/Student [0-9A-F]{4}/g) ?? []).size;
  ok((await aliasCount()) === 0, `${label}/P3: Robotics B has no alias before the withdrawal`);
  await start("P3");
  await noSideways("P3"); await shot("P4-consents");
  await page.click("#wd-st-saeed");
  await page.waitForSelector("#media-withdraw-do");
  const told = (await page.locator("#sheet").innerText()).match(/Student [0-9A-F]{4}|Student\s[0-9A-F]{4}/)?.[0] ?? "";
  ok(told !== "", `${label}/P3: the parent is told the alias in plain words`);
  await page.click("#media-withdraw-do"); await sheetClosed();
  await page.selectOption("#who", "p-mariam");
  await page.goto(page_url + "#squad-sq-roboB"); await page.waitForSelector("h1");
  t = await text();
  ok((await aliasCount()) === 1 && t.includes(told) && !/Saeed/.test(t), `${label}/P3: after the withdrawal Robotics B has exactly one alias, and it is the one the parent was told (${told})`);
  await noSideways("L-pseudonymised"); await shot("L3-pseudonymised");
  await page.goto(page_url + "#students"); await page.waitForSelector("#student-rows table");
  await page.fill("#f-q", "Saeed");
  ok(!/Saeed/.test(await page.locator("#student-rows").innerText()), `${label}/P3: searching the real name finds nothing for a leader`);
  await page.fill("#f-q", "");
  await start("P4");
  await page.locator('#view [data-act="inbox-open"]').first().click();
  ok(/من المدرسة/.test(await text()), `${label}/P4: message opens in Arabic`);
  await page.click('#view [data-act="inbox-alt"]'); await page.waitForTimeout(80);
  ok(/Dear|Congratulations|arrangements|delayed|URGENT/.test(await text()), `${label}/P4: the English original is available`);
  await shot("P4-inbox");
  await start("P5");
  await page.uncheck('[data-cat="celebration"]');
  ok(/تم الحفظ/.test(await text()), `${label}/P5: preference saved`);
  ok(await page.locator('input[type="checkbox"][disabled]').count() === 1 && /لا يمكن إيقافها/.test(await text()), `${label}/P5: emergency cannot be switched off, and why`);
  await noSideways("P5"); await shot("P5-preferences");
  await start("P6");
  await page.click('button[data-act="lang"][data-lang="ar"] >> visible=true');
  ok(await page.locator('.app-body[dir="rtl"]').count() === 1, `${label}/P6: Priya's family view turns right to left`);
  await page.click('button[data-act="lang"][data-lang="en"] >> visible=true');
  ok(await page.locator('.app-body[dir="rtl"]').count() === 0, `${label}/P6: and back`);
  // rule 12: Leen's family
  await page.selectOption("#who", "p-garcia");
  ok(/opens in Year 9/.test(await text()), `${label}/S2: Leen's parent still has a working portal`);
  await shot("S2-parent-of-leen");
  // the suggestion Aarav made reaches Sara tagged "From student"
  await page.selectOption("#who", "p-daniel");
  await page.goto(page_url + "#approve-skills"); await page.waitForSelector("h1");
  ok(/From student/.test(await text()), `${label}/S1: the suggestion shows in Approve skills as From student`);

  // ---- the persona select never cuts a name off, for every persona and both directions
  if (phone) {
    for (const id of ["p-sara", "p-daniel", "p-priya", "p-omar", "p-mariam", "p-falasi", "p-garcia", "p-aarav", "p-leen"]) {
      await page.goto(page_url + "#home"); await page.selectOption("#who", id); if (id === "p-priya") await page.goto(page_url + "#family");
      for (const lang of id === "p-priya" || id.startsWith("p-fal") || id === "p-garcia" || id === "p-aarav" || id === "p-leen" ? ["en", "ar"] : ["en"]) {
        if (lang === "ar") await page.click('button[data-act="lang"][data-lang="ar"] >> visible=true');
        const m = await page.evaluate(() => { const sel = document.getElementById("who"); const cs = getComputedStyle(sel); const c = document.createElement("canvas").getContext("2d"); c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; return [c.measureText(sel.options[sel.selectedIndex].text).width, sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 22, sel.options[sel.selectedIndex].text]; });
        ok(m[0] <= m[1], `${label}: persona select fits for ${id} (${lang}): "${m[2]}" needs ${Math.round(m[0])}px of ${Math.round(m[1])}px`);
        if (lang === "ar") await page.click('button[data-act="lang"][data-lang="en"] >> visible=true');
      }
    }
  }

  // ======================================================================== Phase 4
  const grab = async (sel) => { const [dl] = await Promise.all([page.waitForEvent("download"), page.locator(sel).first().click()]); const r = { name: dl.suggestedFilename(), buf: readFileSync(await dl.path()) }; await page.waitForTimeout(120); return r; };
  const sheetClick = async (sel) => { await page.locator(`#sheet ${sel}`).first().dispatchEvent("click"); };
  const pages4 = { imports: "p-omar", equipment: "p-omar", budget: "p-omar", users: "p-mariam", "school-setup": "p-omar", activity: "p-mariam", reports: "p-mariam" };
  for (const [route, who] of Object.entries(pages4)) {
    await page.selectOption("#who", who); await page.goto(page_url + "#" + route); await page.waitForSelector("#view h1");
    ok(!/not built yet/.test(await text()), `${label}/${route}: screen is built`);
    await noSideways(`phase4-${route}`);
  }
  if (!phone) {
    // ---- A3 import
    await page.locator('.coach [data-act="scn-close"]').first().dispatchEvent("click");
    await page.selectOption("#who", "p-omar"); await page.goto(page_url + "#imports"); await page.waitForSelector("#imp-sample");
    const sample = await grab("#imp-dl");
    ok(sample.buf[0] === 0xef && sample.buf[1] === 0xbb && sample.buf[2] === 0xbf, `${label}/A3: sample CSV downloads with a byte order mark`);
    await page.click("#imp-sample"); await page.waitForSelector("#map-0");
    t = await text();
    ok(/could not tell which column is Year group/i.test(t), `${label}/A3: the unmatched Class column asks for a mapping`);
    ok(await page.locator("#imp-preview").count() === 0, `${label}/A3: no preview until the mapping is fixed`);
    await page.selectOption("#map-4", "year_group"); await page.waitForSelector("#imp-preview");
    const errRows = await page.locator("#imp-preview table >> nth=0").locator("tbody tr").count();
    t = await page.locator("#imp-preview").innerText();
    ok(errRows === 3, `${label}/A3: exactly three rows have errors (${errRows})`);
    ok(/also on row/.test(t) && /year group .14./i.test(t) && /not a real date/.test(t), `${label}/A3: errors say the row and the plain reason`);
    ok(/New students\s*\n?\s*3/i.test(t) && /Leavers/i.test(t) && /Guardian changes/i.test(t), `${label}/A3: preview counts new students, leavers and guardian changes`);
    await page.waitForFunction(() => document.getElementById("toast").hidden, null, { timeout: 8000 }).catch(() => {});
    await shot("A3-import-dryrun");
    await page.click("#imp-apply"); await page.waitForSelector("text=Import applied");
    await page.selectOption("#who", "p-omar"); await page.goto(page_url + "#activity"); await page.waitForSelector("#log-rows table");
    ok(/Imported students/.test(await page.locator("#log-rows").innerText()), `${label}/A3: the import is in the Activity log`);

    // ---- A5 equipment
    await page.goto(page_url + "#equipment"); await page.waitForSelector("#eq-flags");
    t = await text();
    ok(/Rechargeable AA batteries/.test(t) && /reorder/i.test(t) && /service/i.test(t), `${label}/A5: reorder and service flags show`);
    await page.click('button[data-act="eq-issue"]'); await page.waitForSelector("#sheet[open] input[name=eq-a]");
    ok(await page.locator('#sheet input[name=eq-a][value="as-robo3"]').isDisabled(), `${label}/A5: a kit that needs repair cannot be issued`);
    await page.locator('#sheet input[name=eq-a][value="as-robo2"]').check();
    await sheetClick('[data-act="eq-issue-save"]'); await sheetClosed();
    ok(/issued/.test(await page.locator("#toast").innerText()), `${label}/A5: kit issued`);
    await page.locator('tr:has-text("Robotics kit #2") button[data-act="eq-return"]').click(); await page.waitForSelector("#rt-c");
    await page.selectOption("#rt-c", "needs_repair"); await sheetClick('[data-act="eq-return-save"]'); await sheetClosed();
    await page.waitForTimeout(80);
    t = await text();
    ok(/Robotics kit #2 needs repair/.test(t), `${label}/A5: returned as needs repair raises a flag`);
    await shot("A5-equipment");

    // ---- A6 budget, L2 decision
    await page.goto(page_url + "#budget"); await page.waitForSelector("#bud-add");
    await page.click("#bud-add"); await page.waitForSelector("#bd-d");
    await page.fill("#bd-d", "Spare drive motors"); await page.fill("#bd-a", "750");
    await sheetClick('[data-act="bud-save"]'); await sheetClosed();
    ok(/Spare drive motors/.test(await page.locator("#waiting").innerText()), `${label}/A6: the new line waits for the leader`);
    await page.selectOption("#who", "p-mariam"); await page.goto(page_url + "#budget"); await page.waitForSelector("#waiting");
    await page.locator('#waiting li:has-text("Vision sensors") button[data-act="bud-decide"][data-yes="1"]').click(); await page.waitForSelector("#bdn");
    await sheetClick('[data-act="bud-decide-save"]'); await sheetClosed();
    await page.locator('#waiting li:has-text("Doha hotel") button[data-act="bud-decide"][data-yes="0"]').click(); await page.waitForSelector("#bdn");
    await sheetClick('[data-act="bud-decide-save"]');
    ok(/Say why/.test(await page.locator("#bdn-msg").innerText()), `${label}/L2: a rejection needs a note`);
    await page.fill("#bdn", "Too early; ask again once the team is confirmed."); await sheetClick('[data-act="bud-decide-save"]'); await sheetClosed();
    t = await text();
    ok(/Rejected/.test(t) && /Too early/.test(t) && /Approved/.test(t), `${label}/L2: decisions and the note show`);
    await shot("L2-budget");

    // ---- A7 settings, users, activity filters and export
    await page.selectOption("#who", "p-omar"); await page.goto(page_url + "#school-setup"); await page.waitForSelector("#set-minBasePercent");
    await page.fill("#set-minBasePercent", "10"); await page.locator("#set-minBasePercent").dispatchEvent("change");
    ok(/cannot go below 20/.test(await text()), `${label}/A7: the suppression base cannot go below 20`);
    await page.fill("#set-minCell", "3"); await page.locator("#set-minCell").dispatchEvent("change");
    ok(/cannot go below 5/.test(await text()), `${label}/A7: the smallest count cannot go below 5`);
    await page.fill("#set-weeklyCap", "2"); await page.locator("#set-weeklyCap").dispatchEvent("change");
    ok(/Messages per family per week/.test(await text()) && (await page.locator("#set-weeklyCap").inputValue()) === "2", `${label}/A7: a valid change is kept`);
    await shot("A7-settings");
    await page.goto(page_url + "#activity"); await page.waitForSelector("#log-rows table");
    await page.selectOption("#log-area", "Settings and users");
    t = await page.locator("#log-rows").innerText();
    ok(/Changed a setting/.test(t) && /Messages per family per week/.test(t), `${label}/A7: the setting change is in the Activity log, with old and new`);
    ok(!/Recorded attendance/.test(t), `${label}/A7: the area filter narrows the log`);
    const csv = await grab("#log-export");
    ok(csv.buf[0] === 0xef && /When,Who,Area/.test(csv.buf.toString("utf8")), `${label}/A7: Activity log exports as CSV with a byte order mark`);
    ok(/rows? · Settings and users/.test(await page.locator("#toast").innerText()), `${label}/A7: the export toast names the filter`);
    await page.selectOption("#log-area", "");
    await page.selectOption("#who", "p-mariam"); await page.goto(page_url + "#users"); await page.waitForSelector("#role-p-daniel");
    await page.selectOption("#role-p-daniel", "admin");
    await page.goto(page_url + "#activity"); await page.waitForSelector("#log-rows table");
    ok(/Changed a role/.test(await page.locator("#log-rows").innerText()), `${label}/A7: a role change is in the Activity log`);
    await page.selectOption("#role-p-daniel", "teacher").catch(() => {});
    await page.goto(page_url + "#users"); await page.waitForSelector("#role-p-daniel"); await page.selectOption("#role-p-daniel", "teacher");
    await page.selectOption("#who", "p-omar"); await page.goto(page_url + "#users"); await page.waitForSelector("#ct-rows table");
    ok(await page.locator("select[data-input=role]").count() === 0, `${label}/A7: the admin cannot change roles`);
    await page.locator('#ct-rows button[data-act="ct-edit"]').first().click(); await page.waitForSelector("#ct-e");
    await page.fill("#ct-e", "not-an-email"); await sheetClick('[data-act="ct-save"]');
    ok(/does not look right/.test(await page.locator("#ct-msg").innerText()), `${label}/A7: a bad email address is refused`);
    await page.fill("#ct-e", "fixed.address@family.example"); await sheetClick('[data-act="ct-save"]'); await sheetClosed();
    ok(/Contact details saved/.test(await page.locator("#toast").innerText()), `${label}/A7: contact details can be corrected`);

    // ---- L5 subject access export
    await page.selectOption("#who", "p-mariam"); await page.goto(page_url + "#student-st-hamda"); await page.waitForSelector("#sar-btn");
    const sar = await grab("#sar-btn");
    const sarJson = JSON.parse(sar.buf.toString("utf8"));
    ok(sarJson.subjectAccessExport && sarJson.student && typeof sarJson.tookMilliseconds === "number", `${label}/L5: the subject access export parses and records the time`);
    await page.waitForSelector("#sar-took");
    ok(/Done in \d+ ms/.test(await page.locator("#sar-took").innerText()), `${label}/L5: the time it took is shown`);
    await shot("L5-sar"); await sheetClick('[data-act="close-sheet"]'); await sheetClosed();
    const alias = await page.evaluate(() => { const st = JSON.parse(localStorage.getItem("stem-skills-tracker-demo-v1")); const ok2 = new Set(st.data.consents.filter((c) => c.purpose === "media" && c.decision === "granted" && !c.withdrawnOn).map((c) => c.studentId)); return st.data.students.find((s) => s.status === "active" && !ok2.has(s.id)); });
    if (alias) {
      await page.goto(page_url + "#student-" + alias.id); await page.waitForSelector("#sar-btn");
      const s2 = await grab("#sar-btn"); const txt2 = s2.buf.toString("utf8");
      ok(JSON.parse(txt2).subjectAccessExport.pseudonymised === true && !txt2.includes(alias.family), `${label}/L5: a student without media consent is exported under an alias for the leader (${alias.id} ${alias.family}: ${txt2.slice(Math.max(0, txt2.indexOf(alias.family) - 60), txt2.indexOf(alias.family) + 40).replace(/\n/g, " ")})`);
      await sheetClick('[data-act="close-sheet"]'); await sheetClosed();
    }

    // ---- L4 reports: every report, every format, through the fallback path
    const seen = new Set(); let pdfDone = 0;
    mkdirSync(join(shots, "pdf"), { recursive: true });
    for (const who of ["p-mariam", "p-omar", "p-sara"]) {
      await page.selectOption("#who", who); await page.goto(page_url + "#reports"); await page.waitForSelector("article[id^=card-]");
      if (who === "p-mariam") await shot("L4-reports");
      const ids = (await page.$$eval("article[id^=card-]", (els) => els.map((e) => e.id.slice(5)))).slice(0, process.env.SMOKE_FAST ? 2 : 99);
      for (const id of ids) {
        if (seen.has(id)) continue; seen.add(id);
        const c1 = await grab(`#rpt-${id}-csv`); ok(c1.buf[0] === 0xef && c1.buf[1] === 0xbb && c1.buf[2] === 0xbf, `${label}/L4: ${id} CSV starts with a byte order mark`);
        const h1 = await grab(`#rpt-${id}-html`); const hs = h1.buf.toString("utf8");
        ok(!/<script[^>]*\ssrc=/i.test(hs) && /Withheld/i.test(hs) && /Measured/i.test(hs), `${label}/L4: ${id} HTML is self-contained, with the withheld and measured sections`);
        const hrefs = [...hs.matchAll(/(?:href|src)="(https?:[^"]+)"/g)].map((m) => m[1]).filter((u) => !/fonts\.(googleapis|gstatic)\.com/.test(u));
        ok(!hrefs.length, `${label}/L4: ${id} HTML has no external address except Google Fonts (${hrefs.join(",")})`);
        const p1 = await grab(`#rpt-${id}-pdf`); ok(p1.buf.subarray(0, 4).toString() === "%PDF", `${label}/L4: ${id} PDF starts with %PDF`);
        writeFileSync(join(shots, "pdf", `pdf-${id}.pdf`), p1.buf);
        const r = spawnSync("/usr/local/bin/pdftoppm", ["-png", "-r", "70", "-f", "1", "-l", "1", "-singlefile", join(shots, "pdf", `pdf-${id}.pdf`), join(shots, `pdf-${id}`)]);
        ok(r.status === 0, `${label}/L4: ${id} PDF page 1 renders`); pdfDone++;
        const pages = spawnSync("pdfinfo", [join(shots, "pdf", `pdf-${id}.pdf`)]).stdout?.toString() ?? "";
        ok(/Pages:\s+\d+/.test(pages), `${label}/L4: ${id} PDF opens and has pages`);
        const ptxt = spawnSync("pdftotext", ["-layout", join(shots, "pdf", `pdf-${id}.pdf`), "-"]).stdout?.toString() ?? "";
        ok(/Page 1 of \d+/.test(ptxt) && /Generated by/.test(ptxt) && /Withheld figures/.test(ptxt), `${label}/L4: ${id} PDF has page numbers, generated-by and the withheld appendix`);
        await page.waitForTimeout(30);
      }
      await page.waitForTimeout(100);
    }
    ok(process.env.SMOKE_FAST || seen.size === 9, `${label}/L4: all nine reports are available across the three staff roles (${seen.size})`);
    await page.selectOption("#who", "p-omar"); await page.goto(page_url + "#report-student-profile"); await page.waitForSelector("#report-sheet");
    const ar = await grab("#rpt-student-profile-html-ar"); ok(/dir="rtl"/.test(ar.buf.toString("utf8")), `${label}/L4: the Arabic student profile is right to left`);
    await page.goto(page_url + "#reports"); await page.waitForSelector("#your-files table");
    ok((await page.locator("#your-files tbody tr").count()) >= 3, `${label}/L4: Your files lists what was generated`);
    const again = await grab('#your-files button[data-act="rpt-again"]'); ok(again.buf.length > 0, `${label}/L4: a file can be downloaded again`);
    await page.locator("#your-files").scrollIntoViewIfNeeded(); await shot("your-files");
    await page.selectOption("#who", "p-mariam"); await page.goto(page_url + "#report-cohort-coverage"); await page.waitForSelector("#report-sheet");
    t = await page.locator("#report-sheet").innerText();
    ok(/withheld/i.test(t), `${label}/L5: the cohort coverage report shows withheld figures with a reason`);
    ok(await page.locator("#report-sheet .wkey").count() > 0 && !/Reason withheld/.test(t), `${label}/L4: withheld cells carry letters with one key under the table, no per-row reason column`);
    ok(/Tue 15 Dec 2026, \d\d:\d\d/i.test(t), `${label}/L4: report header uses the app date format`);
    await page.goto(page_url + "#reports"); await page.waitForSelector("article[id^=card-]");
    ok(/\d{4}-\d{2}-\d{2}/.test(await page.locator("#rp-from-attendance-register").inputValue()), `${label}/L4: attendance register dates are prefilled`);
    ok(!/2025/.test(await page.locator("#rp-messageId-delivery-log option:checked").innerText()), `${label}/L4: the delivery log report opens on the newest message`);
    await page.goto(page_url + "#report-cohort-coverage"); await page.waitForSelector("#report-sheet");
    await shot("L5-cohort-withheld");
  }

  // ---- every scenario can be walked from the drawer, start to finish
  for (const sid of (process.env.SMOKE_FAST && phone ? [] :  ["T1","T2","T3","T4","T5","T6","T7","T8","T9","T10","T11","A1","A2","A3","A4","A5","A6","A7","L1","L2","L3","L4","L5","P1","P2","P3","P4","P5","P6","S1","S2"])) {
    await demoTool("[data-act=open-scenarios]"); await page.waitForSelector("#sheet[open]");
    await page.locator(`[data-act="start-scn"][data-id="${sid}"]`).dispatchEvent("click"); await sheetClosed();
    await page.waitForSelector("#view h1", { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(40);
    const body = await text();
    ok(!/not built yet|not part of the model/i.test(body) && (await page.locator("#view h1").count()) > 0, `${label}/walk ${sid}: the first page is a real screen (${body.slice(0, 80).replace(/\n/g, " ")} | h1 ${await page.locator("#view h1").count()})`);
    const n = await page.locator(".coach li").count();
    for (let i = 1; i < n; i++) { await page.locator('.coach [data-act="scn-step"]').first().dispatchEvent("click"); }
    await page.locator('.coach [data-act="scn-done"]').first().dispatchEvent("click"); await page.waitForTimeout(30);
    await noSideways(`walk-${sid}`);
  }
  await page.waitForTimeout(500);
  const ticked = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("stem-skills-tracker-demo-v1")).ui.ticks));
  ok(process.env.SMOKE_FAST || ticked.length === 31, `${label}/walk: all 31 scenarios are ticked done (${ticked.length}: missing ${["T1","T2","T3","T4","T5","T6","T7","T8","T9","T10","T11","A1","A2","A3","A4","A5","A6","A7","L1","L2","L3","L4","L5","P1","P2","P3","P4","P5","P6","S1","S2"].filter((x) => !ticked.includes(x)).join(",")})`);

  // ---- shell: outbox, scenarios, reset, design system, menu on phones
  await demoTool("[data-act=open-outbox]");
  await page.waitForSelector("#sheet[open]");
  ok(/Everything the model would have sent/.test(await page.locator("#sheet").innerText()), `${label}: outbox lists what was sent`);
  await shot("outbox"); await page.keyboard.press("Escape");
  await demoTool("[data-act=open-scenarios]"); await page.waitForSelector("#sheet[open]");
  ok((await page.locator("#sheet .scn").count()) === 31, `${label}: scenarios drawer lists all ${await page.locator("#sheet .scn").count()} scenarios`);
  await shot("scenarios"); await page.keyboard.press("Escape");
  await page.goto(page_url + "#design-system");
  await page.waitForSelector("h1");
  await noSideways("design-system"); await shot("design-system");
  await page.selectOption("#who", "p-sara");
  if (viewport.width < 860) {
    ok(await page.locator(".bottombar").isVisible(), `${label}: phone bottom bar`);
    ok((await page.locator(".bottombar a").allInnerTexts()).every((t) => /^[A-Z]/.test(t.trim())), `${label}: bottom bar labels are capitalised`);
    await page.click('button[data-act="open-menu"]');
    await page.waitForSelector("#sheet[open]");
    await shot("menu"); await page.keyboard.press("Escape");
  }
  await demoTool("[data-act=ask-reset]");
  await page.waitForSelector("#sheet[open]");
  if (phone) await page.click('#sheet [data-act="ask-reset"]').catch(() => {});
  await page.click('button[data-act="do-reset"]');
  await sheetClosed();
  ok(/reset|back to its starting data/i.test(await page.locator("#toast").innerText()), `${label}: reset demo`);

  // ---- dark theme, host-set
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await page.goto(page_url + "#student-st-hamda-readiness");
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await page.waitForSelector("#why-h");
  await noSideways("dark"); await shot("dark-readiness");

  ok(errors.length === 0, `${label}: console/page errors: ${errors.join(" | ")}`);
  await ctx.close();
}

if (!process.env.ONLY_CAP) {
  await walk("desktop", { width: 1360, height: 860 });
  await walk("phone", { width: 390, height: 844 }, { isMobile: true, hasTouch: true });
}
// ---- the downloads capability: recorded, unavailable, declined and rate-limited
async function capWalk(kind) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
  await ctx.addInitScript((k) => {
    try { localStorage.setItem("stem-skills-tracker-demo-welcome", "1"); } catch {}
    window.__calls = []; window.__uses = 0; window.__k = k;
    window.claude = { use: async (n) => { window.__uses++; if (n !== "downloads" || k === "null") return null;
      return { save: async (o) => { window.__calls.push({ filename: o.filename, kind: o.data instanceof Blob ? "blob:" + o.data.type : typeof o.data, size: o.data instanceof Blob ? o.data.size : o.data.length }); if (k === "declined") { const e = new Error("declined"); e.code = "declined"; throw e; } if (k === "rate") { const e = new Error("rate"); e.code = "rate_limited"; throw e; } } }; } };
  }, kind);
  const page = await ctx.newPage(); const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(page_url); await page.waitForSelector("#view h1");
  await page.selectOption("#who", "p-omar"); await page.goto(page_url + "#reports"); await page.waitForSelector("article[id^=card-]", { timeout: 5000 }).catch(async () => { console.log("capWalk debug", kind, errors, (await page.locator("body").innerText()).slice(0, 400)); });
  await page.waitForTimeout(150);
  if (kind === "null") {
    ok(await page.locator("#rpt-student-profile-pdf").count() === 0 && await page.locator("#rpt-student-profile-csv").count() === 0, "capability null: download buttons are hidden");
    ok(/can still be read on screen|read the report on screen/i.test(await page.locator("#view").innerText()), "capability null: the page says the report can still be read on screen");
    ok(await page.locator("#view-student-profile").count() === 1, "capability null: View still works");
  } else {
    await page.locator("#rpt-student-profile-csv").click(); await page.waitForTimeout(200);
    await page.locator("#rpt-student-profile-pdf").click(); await page.waitForTimeout(800);
    const calls = await page.evaluate(() => window.__calls);
    if (kind === "ok") {
      ok(calls.length === 2 && /^student-profile-.*\.csv$/.test(calls[0].filename) && /^student-profile-.*\.pdf$/.test(calls[1].filename), `capability: save() got the filenames (${calls.map((c) => c.filename)})`);
      ok(/text\/csv/.test(calls[0].kind) || calls[0].kind === "string", `capability: CSV is sent as text (${calls[0].kind})`);
      ok(/application\/pdf/.test(calls[1].kind), `capability: PDF is sent as a PDF blob (${calls[1].kind})`);
    } else if (kind === "declined") {
      ok(calls.length === 2, `capability declined: one attempt per click, no retry (${calls.length})`);
      ok(/declined/i.test(await page.locator("#toast").innerText()), "capability declined: a quiet toast says so");
    } else if (kind === "rate") {
      ok(calls.length === 2, `capability rate limited: no automatic retry (${calls.length})`);
      ok(/Try again in a moment/.test(await page.locator("#toast").innerText()), "capability rate limited: says try again in a moment");
    }
  }
  ok(errors.length === 0, `capability ${kind}: no console errors (${errors.join("|")})`);
  await ctx.close();
}
for (const k of (process.env.ONLY_CAP ? [process.env.ONLY_CAP] : ["ok", "null", "declined", "rate"])) await capWalk(k);

// ---- the welcome sheet on a first visit
for (const [label, viewport, extra] of [["desktop", { width: 1360, height: 860 }, {}], ["phone", { width: 390, height: 844 }, { isMobile: true, hasTouch: true }]]) {
  const ctx = await browser.newContext({ viewport, ...extra });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
  const page = await ctx.newPage(); const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(page_url); await page.waitForSelector("#sheet[open]");
  const wt = await page.locator("#sheet").innerText();
  ok(/Who do you want to be/.test(wt) && /Teacher|teacher/.test(wt) && /school leader/i.test(wt) && /Arabic/.test(wt) && /Explore freely/.test(wt), `${label}/welcome: three walks and Explore freely`);
  const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  ok(w.sw <= w.iw, `${label}/welcome: no sideways scroll`);
  ok(await page.evaluate(() => document.activeElement?.id === "sheet-title"), `${label}/welcome: focus starts on the heading, not on Close`);
  await page.screenshot({ path: join(shots, `${label}-welcome.png`) });
  await page.click("#welcome-free"); await page.waitForFunction(() => !document.getElementById("sheet").open);
  await page.reload(); await page.waitForSelector("#view h1"); await page.waitForTimeout(150);
  ok(!(await page.evaluate(() => document.getElementById("sheet").open)), `${label}/welcome: dismissed once, it stays dismissed`);
  const ctx2 = await browser.newContext({ viewport, ...extra });
  const p2 = await ctx2.newPage(); await p2.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
  await p2.goto(page_url); await p2.waitForSelector("#sheet[open]");
  await p2.locator('#sheet [data-act="welcome-start"][data-id="P1"]').dispatchEvent("click"); await p2.waitForFunction(() => !document.getElementById("sheet").open); await p2.waitForSelector(".coach");
  ok(await p2.locator('.app-body[dir="rtl"]').count() === 1, `${label}/welcome: the Parent in Arabic walk opens right to left`);
  await ctx2.close();
  ok(errors.length === 0, `${label}/welcome: no console errors (${errors.join("|")})`);
  await ctx.close();
}

await browser.close();

if (failures.length) {
  console.error(`\nSmoke FAILED (${failures.length} of ${checks} checks):`);
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log(`Smoke passed: ${checks} checks on desktop (1360x860) and phone (390x844). Screenshots in e2e/shots/.`);
