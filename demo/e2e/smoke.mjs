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
  const start = async (id) => {
    await page.click("#btn-scenarios");
    await page.waitForSelector("#sheet[open]");
    await page.click(`[data-act="start-scn"][data-id="${id}"]`);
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
  ok(/أبناؤكم/.test(t) && /حمدة الفلاسي/.test(t) && /سعيد الفلاسي/.test(t), `${label}/P1: a card per child, in Arabic`);
  ok(/بانتظار ردّكم/.test(t), `${label}/P1: needs-a-reply is shown`);
  await noSideways("P1"); await shot("P1-parent-home-ar");
  await page.click('button[data-act="open-consent"]');
  await page.waitForSelector("#sheet[open]");
  await shot("P2-consent-sheet");
  await page.click('button[data-act="consent-yes"]');
  await sheetClosed();
  t = await text();
  ok(/لا شيء بانتظار ردّكم/.test(t), `${label}/P2: the request leaves "needs your reply"`);
  await page.click('button[data-act="lang"][data-lang="en"]');
  t = await text();
  ok(/Your\s+children/.test(t) && await page.locator('.app-body[dir="rtl"]').count() === 0, `${label}/P6: switching to English turns the portal left to right`);
  await shot("P1-parent-home-en");
  await page.click('button[data-act="lang"][data-lang="ar"]');

  // ---- S1 student
  await start("S1");
  t = await text();
  ok(/My\s+skills/.test(t) && /Competitions you are ready for/.test(t) && /Nearly there/.test(t), `${label}/S1: student home`);
  await noSideways("S1"); await shot("S1-student-home");
  await page.click('button[data-act="open-self-assess"]');
  await page.waitForSelector("#sa-skill");
  await shot("S1-self-assess");
  await page.click('button[data-act="self-save"]');
  await sheetClosed();
  ok(/Waiting for your coach to confirm/i.test(await text()), `${label}/S1: the self-assessment waits for a coach`);

  // ---- S2 Leen (Year 8)
  await start("S2");
  t = await text();
  ok(/The student portal opens in\s+Year 9/.test(t), `${label}/S2: portal closed message`);
  await noSideways("S2"); await shot("S2-portal-closed");

  // ---- shell: outbox, scenarios, reset, design system, menu on phones
  await page.click("#btn-outbox");
  await page.waitForSelector("#sheet[open]");
  ok(/Nothing sent yet/.test(await page.locator("#sheet").innerText()), `${label}: outbox empty state`);
  await shot("outbox"); await page.keyboard.press("Escape");
  await page.click("#btn-scenarios"); await page.waitForSelector("#sheet[open]");
  ok((await page.locator("#sheet .scn").count()) === 31, `${label}: scenarios drawer lists all ${await page.locator("#sheet .scn").count()} scenarios`);
  await shot("scenarios"); await page.keyboard.press("Escape");
  await page.goto(page_url + "#design-system");
  await page.waitForSelector("h1");
  await noSideways("design-system"); await shot("design-system");
  await page.selectOption("#who", "p-sara");
  if (viewport.width < 860) {
    ok(await page.locator(".bottombar").isVisible(), `${label}: phone bottom bar`);
    await page.click('button[data-act="open-menu"]');
    await page.waitForSelector("#sheet[open]");
    await shot("menu"); await page.keyboard.press("Escape");
  }
  await page.click("#btn-reset");
  await page.waitForSelector("#sheet[open]");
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
