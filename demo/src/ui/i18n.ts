/** Plain-language strings for the parent and student portals (English and Arabic), reused from frontend/src/i18n. */
import type { Lang } from "../types";

const en = {
  "nav.myChildren": "My children", "nav.inbox": "Messages", "nav.preferences": "Contact preferences", "nav.mySkills": "My skills", "nav.home": "Home", "nav.menu": "Menu", "nav.staffView": "Staff view", "nav.parentView": "Parent view",
  "portal.title": "Parent portal", "portal.intro": "See how your children are doing, what is coming up, and anything that needs your reply.", "portal.upcoming": "Upcoming events", "portal.noUpcoming": "No upcoming events.",
  "portal.skills": "What {name} can do", "portal.skillsHint": "Skills a teacher has seen and confirmed.", "portal.noSkills": "No skills recorded yet.", "portal.results": "Results", "portal.noResults": "No results yet.",
  "portal.needsReply": "Needs your reply", "portal.nothingToReply": "Nothing needs your reply.", "portal.skillsCount": "Skills confirmed by a teacher: {n}", "portal.unread": "Unread messages from the school", "portal.noMessages": "No messages yet.",
  "portal.pendingHint": "The school is asking for your decision.", "portal.travelFor": "Travel to {event}", "portal.nextEvent": "Next event", "portal.noNextEvent": "No competition coming up", "portal.seeMessages": "Open messages",
  "portal.openChild": "See {name}'s skills", "portal.year": "Year {n}", "portal.squads": "Squads", "portal.fee": "Entry fee", "portal.recentSkills": "Recently confirmed",
  "levelWords.1": "just starting", "levelWords.2": "building up", "levelWords.3": "confident", "levelWords.4": "excelling",
  "student.title": "My skills", "student.intro": "Hello {name}. These are the skills your teachers have confirmed, and competitions you could aim for.", "student.recommended": "Competitions you are ready for", "student.almost": "Nearly there",
  "student.selfAssess": "Suggest a skill", "student.selfAssessHint": "Tell your coach about a skill you can show, and what you did as evidence. Your coach confirms it before it counts.", "student.closed": "The student portal opens in Year {year}.", "student.closedBody": "Until then, your coach and your family can see your skills for you. Ask your coach if you want to know where you are.",
  "student.waiting": "Waiting for your coach to confirm", "student.noReady": "Nothing yet. Keep going: the list below shows what is closest.", "student.noAlmost": "Nothing is nearly there right now.", "student.missing": "Still to show", "student.skillsConfirmed": "Skills your teachers confirmed",
  "common.language": "Language", "common.view": "View", "common.close": "Close", "common.cancel": "Cancel", "common.save": "Save", "common.date": "Date", "common.placement": "{p} of {f}", "common.fieldMissing": "Field size not recorded", "common.skill": "Skill", "common.level": "Level",
  "domain.Coding": "Coding", "domain.Robotics": "Robotics", "domain.AI": "Artificial intelligence", "domain.Engineering": "Engineering", "domain.Science": "Science", "domain.Design": "Design", "domain.Collaboration": "Collaboration and communication",
} as const;
type Key = keyof typeof en;
const ar: Record<Key, string> = {
  "nav.myChildren": "أبنائي", "nav.inbox": "الرسائل", "nav.preferences": "تفضيلات التواصل", "nav.mySkills": "مهاراتي", "nav.home": "الرئيسية", "nav.menu": "القائمة", "nav.staffView": "عرض الموظفين", "nav.parentView": "واجهة ولي الأمر",
  "portal.title": "بوابة أولياء الأمور", "portal.intro": "تابعوا تقدّم أبنائكم والفعاليات القادمة، وكل ما يحتاج إلى ردّكم.", "portal.upcoming": "الفعاليات القادمة", "portal.noUpcoming": "لا توجد فعاليات قادمة.",
  "portal.skills": "مهارات {name}", "portal.skillsHint": "مهارات لاحظها معلّم واعتمدها.", "portal.noSkills": "لم تُسجَّل مهارات بعد.", "portal.results": "النتائج", "portal.noResults": "لا توجد نتائج بعد.",
  "portal.needsReply": "بانتظار ردّكم", "portal.nothingToReply": "لا شيء بانتظار ردّكم.", "portal.skillsCount": "مهارات أكّدها المعلّم: {n}", "portal.unread": "رسائل غير مقروءة من المدرسة", "portal.noMessages": "لا توجد رسائل بعد.",
  "portal.pendingHint": "تطلب المدرسة قراركم.", "portal.travelFor": "السفر إلى {event}", "portal.nextEvent": "الفعالية القادمة", "portal.noNextEvent": "لا توجد مسابقة قادمة", "portal.seeMessages": "فتح الرسائل",
  "portal.openChild": "مهارات {name}", "portal.year": "الصف {n}", "portal.squads": "الفرق", "portal.fee": "رسوم المشاركة", "portal.recentSkills": "اعتُمدت مؤخرًا",
  "levelWords.1": "في البداية", "levelWords.2": "في طور التطوّر", "levelWords.3": "بثقة", "levelWords.4": "بتميّز",
  "student.title": "مهاراتي", "student.intro": "مرحبًا {name}. هذه المهارات التي أكّدها معلّموك، والمسابقات التي يمكنك السعي إليها.", "student.recommended": "مسابقات لديك الجاهزية لها", "student.almost": "على وشك الجاهزية",
  "student.selfAssess": "اقتراح مهارة", "student.selfAssessHint": "أخبر مدرّبك بمهارة يمكنك إظهارها وما فعلته دليلًا عليها. يؤكّدها المدرّب قبل احتسابها.", "student.closed": "تُفتح بوابة الطلاب في الصف {year}.", "student.closedBody": "حتى ذلك الحين يستطيع مدرّبك وأسرتك الاطّلاع على مهاراتك. اسأل مدرّبك إن أردت معرفة موقعك.",
  "student.waiting": "بانتظار تأكيد المدرّب", "student.noReady": "لا شيء بعد. واصل التقدّم: القائمة أدناه تُظهر الأقرب إليك.", "student.noAlmost": "لا شيء على وشك الجاهزية الآن.", "student.missing": "ما زال عليك إظهاره", "student.skillsConfirmed": "مهارات أكّدها معلّموك",
  "common.language": "اللغة", "common.view": "عرض", "common.close": "إغلاق", "common.cancel": "إلغاء", "common.save": "حفظ", "common.date": "التاريخ", "common.placement": "{p} من أصل {f}", "common.fieldMissing": "عدد المشاركين غير مسجّل", "common.skill": "المهارة", "common.level": "المستوى",
  "domain.Coding": "البرمجة", "domain.Robotics": "الروبوتات", "domain.AI": "الذكاء الاصطناعي", "domain.Engineering": "الهندسة", "domain.Science": "العلوم", "domain.Design": "التصميم", "domain.Collaboration": "التعاون والتواصل",
};
export type TKey = Key;
export function t(lang: Lang, key: Key, vars: Record<string, string | number> = {}): string {
  const s = (lang === "ar" ? ar : en)[key] ?? en[key];
  return s.replace(/\{(\w+)\}/g, (_m, k) => String(vars[k] ?? `{${k}}`));
}
