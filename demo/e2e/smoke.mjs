// Walks scenarios T1, T7, L1, P1, S1 and S2 against dist/ on a desktop and a phone viewport.
// Fails on any console error or page error, and on sideways scroll. Screenshots go to e2e/shots/.
import { chromium } from "playwright-core";
import { readdirSync, existsSync, mkdirSync, rmSync } from "node:fs";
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
  ok(/Mariam Al Falasi/.test(await text()) && /نسخة النموذج 1/.test(await text()), `${label}/P2: consent records who and the form version`);
  await start("P3");
  await noSideways("P3"); await shot("P4-consents");
  await page.click("#wd-st-saeed");
  await page.waitForSelector("#media-withdraw-do");
  ok(/Student [0-9A-F]{4}/.test(await page.locator("#sheet").innerText()), `${label}/P3: the parent is told the alias in plain words`);
  await page.click("#media-withdraw-do"); await sheetClosed();
  await page.selectOption("#who", "p-mariam");
  await page.goto(page_url + "#squad-sq-roboB"); await page.waitForSelector("h1");
  t = await text();
  ok(/Student [0-9A-F]{4}/.test(t) && !/Saeed/.test(t), `${label}/P3: the leader sees Saeed under an alias`);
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

await walk("desktop", { width: 1360, height: 860 });
await walk("phone", { width: 390, height: 844 }, { isMobile: true, hasTouch: true });
await browser.close();

if (failures.length) {
  console.error(`\nSmoke FAILED (${failures.length} of ${checks} checks):`);
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log(`Smoke passed: ${checks} checks on desktop (1360x860) and phone (390x844). Screenshots in e2e/shots/.`);
