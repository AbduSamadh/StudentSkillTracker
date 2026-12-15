/** The parent portal: home with a children switcher, consents, inbox and preferences. English and Arabic, right to left in Arabic. */
import type { Lang, Student } from "../types";
import { h, raw, esc, Safe } from "../ui/h";
import { btn, empty, eyebrow, hl, levelPill, notice, tag } from "../ui/components";
import { icon } from "../ui/icons";
import { form } from "../ui/forms";
import { childrenOf } from "../logic/access";
import { currentEditions } from "../logic/flags";
import { readinessFor, LEVEL_NAMES_AR } from "../logic/readiness";
import { aliasOf, hasConsent, latest } from "../logic/consent";
import { competitionOf, editionById, squadsOfStudent } from "../logic/summary";
import { fmtDate, fmtDateAr, fmtDateTime, daysBetween } from "../logic/dates";
import { OPT_OUT_TYPES } from "../logic/messaging";
import type { Ctx } from "./ctx";
import { displayName } from "./ctx";

const T = {
  en: { title: "Parent portal", intro: "See how your children are doing, what is coming up, and anything that needs your reply.", yourChildren: "Your children", year: "Year {n}", next: "Next event", inDays: "in {n} days", bring: "What to bring", noBring: "The school will send the arrangements closer to the date.", consents: "Consents", progress: "How {name} is doing", narrative: "{name} is secure in {n} of {m} skills for {event}.", strengths: "Going well", steps: "Next steps", noSteps: "Everything for this event is in place.", reply: "Needs your reply", nothing: "Nothing needs your reply.", respond: "Respond", unread: "Unread messages from the school: {n}", open: "Open messages",
    travel: "Travel to {event}", media: "Photos and video", comms: "Programme messages", data: "Recording skills and results", given: "Given", notGiven: "Not given", withdrawn: "Withdrawn", waiting: "Waiting for your reply", declined: "Declined", record: "Recorded {date} by {by}, form version {v}.", giveAgain: "Give consent", withdraw: "Withdraw", consentsTitle: "Consents", consentsIntro: "What you have agreed to. You can change your mind at any time. The teacher sees every change straight away.",
    withdrawTitle: "Withdraw photo and video consent for {name}?", withdrawBody: "From now on {name} is shown as “{alias}” to school leaders and in every report or file the school makes, including the names of squads and events. Nothing already sent is recalled. You can give consent again whenever you like.", withdrawDone: "Done. From now on {name} appears as “{alias}” in leader views and in every report or file.", giveDone: "Thank you. Photo and video consent is recorded for {name}.", cancel: "Cancel",
    inbox: "Messages", inboxIntro: "Messages from the school about your children. Tap one to read it.", none: "No messages yet.", original: "Show the English original", other: "Show the Arabic version", backList: "Back to messages", from: "From the school", read: "Read",
    prefs: "Contact preferences", prefsIntro: "Choose how the school contacts you, in which language, and which messages you receive.", lang: "Language", channel: "Preferred channel", quiet: "Quiet hours", quietHint: "Messages that are not urgent wait until quiet hours end.", categories: "Message types", categoriesHint: "Switch off a type and you will no longer receive it.", emergency: "Emergency messages", emergencyWhy: "Always on. Safety and urgent school news must reach every family, so this one cannot be switched off. It is still never sent without your consent.", saved: "Saved.", receive: "Receive", closedLine: "{name}'s own portal opens in Year {y}. You can see everything here.", from_: "From", to_: "To", whatsapp: "WhatsApp", email: "Email", in_app: "Parent portal", cat: { logistics: "Event arrangements", celebration: "Celebrations", result_notification: "Results", progress_report: "Progress notes", consent_request: "Consent requests", selection_notice: "Selection notices" } as Record<string, string>,
    lv: { 1: "just starting", 2: "building up", 3: "confident", 4: "excelling" } as Record<number, string> },
  ar: { title: "بوابة أولياء الأمور", intro: "تابعوا تقدّم أبنائكم والفعاليات القادمة، وكل ما يحتاج إلى ردّكم.", yourChildren: "أبناؤكم", year: "الصف {n}", next: "الفعالية القادمة", inDays: "بعد {n} يومًا", bring: "ما يجب إحضاره", noBring: "سترسل المدرسة الترتيبات قبل الموعد.", consents: "الموافقات", progress: "كيف يسير {name}", narrative: "{name}: مستوى «متمكّن» في {n} من {m} مهارة في {event}.", strengths: "نقاط القوة", steps: "الخطوات التالية", noSteps: "كل ما تتطلبه هذه الفعالية متوفر.", reply: "بانتظار ردّكم", nothing: "لا شيء بانتظار ردّكم.", respond: "الرد", unread: "رسائل غير مقروءة من المدرسة: {n}", open: "فتح الرسائل",
    travel: "السفر إلى {event}", media: "الصور ومقاطع الفيديو", comms: "رسائل البرنامج", data: "تسجيل المهارات والنتائج", given: "تمت الموافقة", notGiven: "لم تتم الموافقة", withdrawn: "تم سحب الموافقة", waiting: "بانتظار ردّكم", declined: "تم الرفض", record: "سُجّلت في {date} بواسطة {by}، نسخة النموذج {v}.", giveAgain: "منح الموافقة", withdraw: "سحب الموافقة", consentsTitle: "الموافقات", consentsIntro: "ما وافقتم عليه. يمكنكم تغيير رأيكم في أي وقت، ويرى المعلّم كل تغيير فورًا.",
    withdrawTitle: "سحب موافقة الصور والفيديو لـ{name}؟", withdrawBody: "من الآن فصاعدًا يظهر {name} لقادة المدرسة وفي كل تقرير أو ملف تُنشئه المدرسة باسم رمزي «{alias}». لا يُسترجع ما أُرسل سابقًا، ويمكنكم منح الموافقة من جديد في أي وقت.", withdrawDone: "تم. من الآن فصاعدًا يظهر {name} باسم «{alias}» في عروض القادة وفي كل تقرير أو ملف.", giveDone: "شكرًا لكم. سُجّلت موافقة الصور والفيديو لـ{name}.", cancel: "إلغاء",
    inbox: "الرسائل", inboxIntro: "رسائل من المدرسة حول أبنائكم. انقروا على الرسالة لقراءتها.", none: "لا توجد رسائل بعد.", original: "عرض النص الإنجليزي الأصلي", other: "عرض النسخة العربية", backList: "العودة إلى الرسائل", from: "من المدرسة", read: "مقروءة",
    prefs: "تفضيلات التواصل", prefsIntro: "اختاروا طريقة تواصل المدرسة معكم واللغة وأنواع الرسائل التي تصلكم.", lang: "اللغة", channel: "القناة المفضلة", quiet: "ساعات الهدوء", quietHint: "تنتظر الرسائل غير العاجلة حتى تنتهي ساعات الهدوء.", categories: "أنواع الرسائل", categoriesHint: "أوقفوا نوعًا ولن تصلكم رسائله.", emergency: "رسائل الطوارئ", emergencyWhy: "مفعّلة دائمًا. يجب أن تصل رسائل السلامة وأخبار المدرسة العاجلة إلى كل أسرة، لذلك لا يمكن إيقافها. ولا تُرسل أبدًا دون موافقتكم.", saved: "تم الحفظ.", receive: "استلام", closedLine: "تُفتح بوابة {name} الخاصة في الصف {y}. يمكنكم رؤية كل شيء هنا.", from_: "من", to_: "إلى", whatsapp: "واتساب", email: "البريد الإلكتروني", in_app: "بوابة أولياء الأمور", cat: { logistics: "ترتيبات الفعاليات", celebration: "التهاني", result_notification: "النتائج", progress_report: "ملاحظات التقدّم", consent_request: "طلبات الموافقة", selection_notice: "إشعارات الاختيار" } as Record<string, string>,
    lv: { 1: "في البداية", 2: "في طور التطوّر", 3: "بثقة", 4: "بتميّز" } as Record<number, string> },
};
export const tx = (lang: Lang, k: Exclude<keyof typeof T.en, "cat" | "lv">, v: Record<string, string | number> = {}) => (T[lang][k] as string).replace(/\{(\w+)\}/g, (_m, x) => String(v[x] ?? `{${x}}`));
const cat = (lang: Lang, k: string) => T[lang].cat[k] ?? k;
const fd = (lang: Lang, d: string) => (lang === "ar" ? fmtDateAr(d) : fmtDate(d));
export const portalForm = () => form("portal", { child: "", open: "", alt: false, saved: "" });
const first = (s: Student, lang: Lang) => (lang === "ar" && s.nameAr ? s.nameAr.split(" ")[0] : s.given);
const evName = (c: Ctx, id: string, lang: Lang) => { const e = editionById(c.data, id); return lang === "ar" ? e.nameAr ?? competitionOf(c.data, e).nameAr : e.name; };
const bdi = (t: string) => `<bdi>${esc(t)}</bdi>`;

export function pickChild(c: Ctx): Student | undefined {
  const kids = childrenOf(c.data, c.me);
  const f = portalForm();
  return kids.find((k) => k.id === f.child) ?? kids[0];
}

export function parentHome(c: Ctx): Safe {
  const d = c.data, lang = c.lang, ar = lang === "ar";
  const kids = childrenOf(d, c.me);
  const kid = pickChild(c);
  const unread = c.me.guardianId ? d.deliveries.filter((x) => x.guardianId === c.me.guardianId && (x.status === "delivered" || x.status === "sent") && !x.openedAt && !x.readInPortal).length : 0;
  if (!kid) return h`${empty(ar ? "لا يوجد أبناء مرتبطون بحسابكم بعد" : "No children are linked to your account yet", ar ? "يُرجى التواصل مع إدارة المدرسة لربط سجل ابنكم." : "Please contact the school office so they can link your child's record.")}`;
  const eds = currentEditions(d, kid.id, c.today).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  const next = eds[0];
  const tierRank: Record<string, number> = { school: 0, inter_school: 1, emirate: 2, national: 3, international: 4 };
  const focusEd = [...eds].sort((a, b) => tierRank[b.tier] - tierRank[a.tier] || (a.startsOn < b.startsOn ? -1 : 1))[0];
  const res = focusEd ? readinessFor(d, kid.id, focusEd) : null;
  const secure = res ? res.lines.filter((l) => l.earned >= 3).length : 0;
  const lab = (code: string) => { const k = d.skills.find((x) => x.code === code)!; return ar ? k.parentAr : k.parentEn; };
  const strengths = res ? [...res.lines].filter((l) => l.earned >= 3).sort((a, b) => b.earned - a.earned || b.req.weight - a.req.weight).slice(0, 3) : [];
  const gaps = res ? res.gaps.slice(0, 2) : [];
  const bringMsg = next ? d.messages.filter((m) => (m.status === "released" || m.status === "completed") && m.type === "logistics" && m.editionId === next.id && m.studentIds.includes(kid.id) && m.variables.kit_list).sort((a, b) => (a.createdOn < b.createdOn ? 1 : -1))[0] : undefined;
  const reqs = d.consentRequests.filter((r) => r.studentId === kid.id);
  const open = reqs.filter((r) => r.status === "open");
  const sqs = squadsOfStudent(d, kid.id);
  const portalClosed = kid.year < d.settings.studentPortalMinYear;
  return h`
    <section class="hero">
      ${eyebrow(`${tx(lang, "title")} · ${ar ? c.me.nameAr ?? c.me.name : c.me.name}`)}
      <h1>${ar ? hl(tx(lang, "yourChildren")) : h`Your ${hl("children")}`}</h1><p>${tx(lang, "intro")}</p></section>
    ${unread ? h`<div class="notice info" role="status">${icon("mail", 20)}<div class="nb"><strong>${tx(lang, "unread", { n: unread })}</strong><a href="#inbox">${tx(lang, "open")}</a></div></div><div class="mt"></div>` : ""}
    <div class="chips" role="group" aria-label="${ar ? "الأبناء" : "Children"}">${kids.map((k) => raw(`<button type="button" class="chip plain" data-act="portal-child" data-id="${k.id}" aria-pressed="${k.id === kid.id}" data-fid="pc-${k.id}">${bdi(displayName(k, lang))} <span class="small">· ${esc(tx(lang, "year", { n: k.year }))}</span></button>`))}</div>
    ${portalClosed ? h`<div class="mt">${notice("info", tx(lang, "closedLine", { name: first(kid, lang), y: d.settings.studentPortalMinYear }), "")}</div>` : ""}
    <div class="cols even mt">
      <section class="panel"><div class="panel-head"><h2>${tx(lang, "next")}</h2></div>
        ${next ? h`<p><strong>${ar ? next.nameAr ?? competitionOf(d, next).nameAr : next.name}</strong></p><p class="muted">${fd(lang, next.startsOn)} · ${tx(lang, "inDays", { n: daysBetween(c.today, next.startsOn) })} · ${ar ? next.venueAr ?? next.venue : next.venue}</p>
          <p class="eyebrow mt">${tx(lang, "bring")}</p>${bringMsg ? h`<p>${bringMsg.variables.kit_list}</p><p class="small muted">${ar ? "الاجتماع" : "Meet"}: ${bringMsg.variables.meet_time} · ${ar ? "الاستلام" : "Pick-up"}: ${bringMsg.variables.pickup_time}</p>` : h`<p class="muted">${tx(lang, "noBring")}</p>`}` : h`<p class="muted">${ar ? "لا توجد مسابقة قادمة" : "No competition coming up"}</p>`}
        <p class="small muted mt">${raw(sqs.map((q) => bdi(ar ? q.nameAr ?? q.name : q.name)).join(" · "))}</p></section>
      <section class="panel"><div class="panel-head"><h2>${tx(lang, "consents")}</h2><a href="#consents">${ar ? "كل الموافقات" : "All consents"}</a></div>
        <ul class="list">${[...reqs.map((r) => h`<li style="flex-wrap:wrap"><div class="li-main"><strong>${tx(lang, "travel", { event: evName(c, r.editionId, lang) })}</strong><span class="li-sub">${r.status === "open" ? tx(lang, "waiting") : r.status === "granted" ? tx(lang, "given") : tx(lang, "declined")}</span></div>${r.status === "open" ? btn(tx(lang, "respond"), { act: "open-consent", data: { id: r.id }, kind: "primary", sm: true }) : tag(r.status === "granted" ? tx(lang, "given") : tx(lang, "declined"), r.status === "granted" ? "ok" : "warn", r.status === "granted" ? "circleCheck" : "circleX")}</li>`),
          h`<li><div class="li-main"><strong>${tx(lang, "media")}</strong></div>${hasConsent(d, kid, "media") ? tag(tx(lang, "given"), "ok", "circleCheck") : tag(tx(lang, "notGiven"), "warn", "circleX")}</li>`]}</ul>
        ${open.length ? "" : h`<p class="small muted mt-s">${tx(lang, "nothing")}</p>`}</section></div>
    <section class="panel mt"><div class="panel-head"><h2>${tx(lang, "progress", { name: first(kid, lang) })}</h2></div>
      ${res && focusEd ? h`<p style="font-size:18px">${tx(lang, "narrative", { name: first(kid, lang), n: secure, m: res.lines.length, event: ar ? focusEd.nameAr ?? competitionOf(d, focusEd).nameAr : focusEd.name })}</p>
        <div class="cols even mt"><div><p class="eyebrow">${tx(lang, "strengths")}</p><ul class="list">${strengths.map((l) => h`<li class="edge d-${l.req.skill.domain}"><div class="li-main"><strong>${lab(l.req.skill.code)}</strong></div><span class="tag ok">${T[lang].lv[l.earned]}</span></li>`)}</ul></div>
        <div><p class="eyebrow">${tx(lang, "steps")}</p>${gaps.length ? h`<ul class="list">${gaps.map((g) => h`<li class="edge d-${g.req.skill.domain}"><div class="li-main"><strong>${lab(g.req.skill.code)}</strong><span class="li-sub">${g.earned ? T[lang].lv[g.earned] : ar ? "لم تُظهَر بعد" : "not shown yet"}</span></div></li>`)}</ul>` : h`<p class="muted">${tx(lang, "noSteps")}</p>`}</div></div>` : h`<p class="muted">${ar ? "لا توجد فعالية قادمة لعرض التقدّم نحوها." : "There is no event coming up to show progress for."}</p>`}</section>`;
}

export function consentsView(c: Ctx): Safe {
  const d = c.data, lang = c.lang, ar = lang === "ar";
  const kids = childrenOf(d, c.me);
  return h`<header class="page-head">${eyebrow(tx(lang, "title"))}<h1>${hl(tx(lang, "consentsTitle"))}</h1><p>${tx(lang, "consentsIntro")}</p></header>
    ${kids.map((k) => {
      const reqs = d.consentRequests.filter((r) => r.studentId === k.id);
      const media = latest(d, k.id, "media"); const mediaOn = hasConsent(d, k, "media");
      const comm = d.consents.filter((x) => x.studentId === k.id && x.purpose === "communications" && x.guardianId === c.me.guardianId).sort((a, b) => (a.decidedOn < b.decidedOn ? 1 : -1))[0];
      const byName = (by?: string) => { const who = by ?? c.me.name; if (!ar) return who; if (who === "School (MIS import)") return "المدرسة (استيراد من نظام المدرسة)"; const g = d.guardians.find((x) => x.name === who); return g?.nameAr ?? who; };
      const rec = (x?: { decidedOn: string; by?: string; version?: number }) => x ? h`<p class="small muted mt-s">${tx(lang, "record", { date: fd(lang, x.decidedOn.slice(0, 10)), by: byName(x.by), v: x.version ?? 1 })}</p>` : "";
      return h`<section class="panel mt" aria-labelledby="cs-${k.id}"><h2 id="cs-${k.id}">${raw(bdi(displayName(k, lang)))} <span class="muted small">${tx(lang, "year", { n: k.year })}</span></h2>
        <ul class="list mt-s">
          ${reqs.map((r) => h`<li style="flex-wrap:wrap"><div class="li-main"><strong>${tx(lang, "travel", { event: evName(c, r.editionId, lang) })}</strong>${r.status !== "open" ? rec(d.consents.find((x) => x.studentId === k.id && x.purpose === "travel" && x.editionId === r.editionId)) : ""}</div>${r.status === "open" ? h`${tag(tx(lang, "waiting"), "warn", "hourglass")}${btn(tx(lang, "respond"), { act: "open-consent", data: { id: r.id }, kind: "primary", sm: true })}` : tag(r.status === "granted" ? tx(lang, "given") : tx(lang, "declined"), r.status === "granted" ? "ok" : "warn", r.status === "granted" ? "circleCheck" : "circleX")}</li>`)}
          <li style="flex-wrap:wrap"><div class="li-main"><strong>${tx(lang, "media")}</strong>${rec(media)}${!mediaOn && media?.withdrawnOn ? h`<p class="small muted">${tx(lang, "withdrawn")}: ${fd(lang, media.withdrawnOn.slice(0, 10))}</p>` : ""}</div>${mediaOn ? h`${tag(tx(lang, "given"), "ok", "circleCheck")}${btn(tx(lang, "withdraw"), { act: "media-withdraw-ask", data: { id: k.id }, sm: true, ic: "eyeOff", id: `wd-${k.id}` })}` : h`${tag(media?.withdrawnOn ? tx(lang, "withdrawn") : tx(lang, "notGiven"), "warn", "circleX")}${btn(tx(lang, "giveAgain"), { act: "media-give", data: { id: k.id }, sm: true, kind: "primary", ic: "camera" })}`}</li>
          <li><div class="li-main"><strong>${tx(lang, "comms")}</strong>${rec(comm)}</div>${comm?.withdrawnOn ? tag(tx(lang, "withdrawn"), "warn", "circleX") : tag(tx(lang, "given"), "ok", "circleCheck")}</li>
        </ul></section>`;
    })}`;
}

export function inboxView(c: Ctx): Safe {
  const d = c.data, lang = c.lang, ar = lang === "ar", f = portalForm();
  const mine = d.deliveries.filter((x) => x.guardianId === c.me.guardianId && ["sent", "delivered", "read"].includes(x.status)).sort((a, b) => ((b.sentAt ?? "") < (a.sentAt ?? "") ? -1 : 1));
  const cur = mine.find((x) => x.id === f.open);
  const nameOf = (id: string) => d.messages.find((m) => m.id === id)?.title ?? "";
  if (cur) {
    const alt = !!f.alt && (cur.bodyAlt ?? "");
    const body = alt ? cur.bodyAlt! : cur.body; const subj = alt ? cur.subjectAlt! : cur.subject;
    const bodyAr = alt ? cur.lang !== "ar" : cur.lang === "ar";
    return h`<header class="page-head"><button type="button" class="btn sm" data-act="inbox-back">${icon(ar ? "arrowRight" : "arrowLeft", 16)}<span>${tx(lang, "backList")}</span></button></header>
      <article class="panel"><p class="eyebrow">${tx(lang, "from")} · ${cur.sentAt ? fmtDateTime(cur.sentAt) : ""}</p><div ${bodyAr ? raw('dir="rtl" lang="ar"') : raw('dir="ltr" lang="en"')}><h1 class="msg-h">${subj}</h1><div class="mail mt-s"><pre style="font-size:16px;color:var(--text)">${body}</pre></div></div>
        ${cur.bodyAlt ? h`<div class="row mt">${btn(alt ? (ar ? "عرض النسخة العربية" : "Show my language") : cur.lang === "ar" ? tx(lang, "original") : tx(lang, "other"), { act: "inbox-alt", ic: "languages", sm: true })}</div>` : ""}</article>`;
  }
  return h`<header class="page-head">${eyebrow(tx(lang, "title"))}<h1>${hl(tx(lang, "inbox"))}</h1><p>${tx(lang, "inboxIntro")}</p></header>
    ${mine.length ? h`<ul class="list">${mine.map((x) => { const unread = !x.openedAt && !x.readInPortal; return h`<li${unread ? raw(' style="border-inline-start:4px solid var(--spark)"') : ""}><div class="li-main"><strong>${x.subject}</strong><span class="li-sub">${x.sentAt ? fd(lang, x.sentAt.slice(0, 10)) : ""} · ${nameOf(x.messageId)}</span></div>${unread ? tag(ar ? "جديدة" : "New", "spark") : tag(tx(lang, "read"), "outline", "check")}${btn(ar ? "فتح" : "Open", { act: "inbox-open", data: { id: x.id }, sm: true, ic: "arrowRight", id: `open-${x.id}` })}</li>`; })}</ul>` : empty(tx(lang, "none"), tx(lang, "inboxIntro"))}`;
}

export function preferencesView(c: Ctx): Safe {
  const d = c.data, lang = c.lang, ar = lang === "ar";
  const g = d.guardians.find((x) => x.id === c.me.guardianId)!;
  const q = g.quiet ?? { start: d.settings.quietStart, end: d.settings.quietEnd };
  const f = portalForm();
  return h`<header class="page-head">${eyebrow(tx(lang, "title"))}<h1>${hl(tx(lang, "prefs"))}</h1><p>${tx(lang, "prefsIntro")}</p></header>
    ${f.saved ? h`<div role="status" aria-live="polite">${notice("ok", tx(lang, "saved"), "")}</div><div class="mt"></div>` : ""}
    <section class="panel"><div class="gridform"><fieldset><legend>${tx(lang, "lang")}</legend><div class="stack-v" style="gap:8px">${(["ar", "en"] as const).map((l) => raw(`<label class="opt"><input type="radio" name="pf-lang" data-input="pref" data-field="lang" value="${l}"${g.lang === l ? " checked" : ""}><span lang="${l}">${l === "ar" ? "العربية" : "English"}</span></label>`))}</div></fieldset>
      <div class="field"><label for="pf-ch">${tx(lang, "channel")}</label><select id="pf-ch" data-input="pref" data-field="channel">${(["whatsapp", "email", "in_app"] as const).map((k) => raw(`<option value="${k}"${g.channel === k ? " selected" : ""}>${esc(T[lang][k])}</option>`))}</select></div>
      <div><p class="small" style="font-weight:600">${tx(lang, "quiet")}</p><div class="row" style="flex-wrap:nowrap"><div class="field grow"><label for="pf-qs" class="small">${tx(lang, "from_")}</label><input id="pf-qs" type="time" data-input="pref" data-field="qstart" value="${q.start}"></div><div class="field grow"><label for="pf-qe" class="small">${tx(lang, "to_")}</label><input id="pf-qe" type="time" data-input="pref" data-field="qend" value="${q.end}"></div></div><span class="hint">${tx(lang, "quietHint")}</span></div></div></section>
    <section class="panel mt"><div class="panel-head"><h2>${tx(lang, "categories")}</h2></div><p class="small muted">${tx(lang, "categoriesHint")}</p>
      <div class="stack-v mt-s" style="gap:8px">${OPT_OUT_TYPES.map((k) => raw(`<label class="opt"><input type="checkbox" data-input="pref" data-field="cat" data-cat="${k}"${g.optOuts.includes(k) ? "" : " checked"}><span>${tx(lang, "receive")}: ${esc(cat(lang, k))}</span></label>`))}
      <label class="opt" style="opacity:.85"><input type="checkbox" checked disabled><span><strong>${tx(lang, "emergency")}</strong><br><span class="muted">${tx(lang, "emergencyWhy")}</span></span></label></div></section>`;
}
void LEVEL_NAMES_AR; void levelPill; void aliasOf;
