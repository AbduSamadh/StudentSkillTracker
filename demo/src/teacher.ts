/** Actions for the teacher-work screens (Phase 2). Wired into the event loop in main.ts. */
import type { AttendanceStatus, Level } from "./types";
import { change, commit, getState, markUndo, nextId, nowIso, person } from "./store";
import { DEMO_TODAY, halfTerm } from "./logic/dates";
import { NEGATIVE_TYPES, createMessage, audience } from "./logic/writes";
import { mf, vars } from "./views/messages";
import { approveAward, checkFlagsAgain, recordResult, rejectAward, removeRequirement, resolveFlag, setRequirement, submitWrite, suggestCompetition } from "./logic/writes";
import { generateNotes } from "./logic/insights";
import { scopedStudents, squadMembers, mySquads } from "./logic/access";
import { fullName } from "./logic/summary";
import { h, raw, esc, Safe } from "./ui/h";
import { btn } from "./ui/components";
import { icon } from "./ui/icons";
import { forms, picker, pickers, pickedHtml, pickResults, skillPicker } from "./ui/forms";
import { att, chooseSquad } from "./views/attendance";
import { rec, saved, readinessSnapshot, LEVEL_WORD } from "./views/record";
import { ap, proposedFor } from "./views/approve";
import { rs, chooseResultSquad } from "./views/results";
import { squadUi } from "./views/squads";
import { fl } from "./views/flags";
import { cf } from "./views/competitions";
import type { Ctx } from "./views/ctx";
import { plural } from "./views/ctx";

export interface Deps { render: (o?: { top?: boolean }) => void; toast: (m: string, o?: { undo?: boolean }) => void; openSheet: (t: string, b: Safe | string) => void; closeSheet: () => void; ctx: () => Ctx }
const $ = (sel: string) => document.querySelector(sel) as HTMLElement | null;
const val = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";
const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

export function teacherActions(D: Deps): Record<string, (el: HTMLElement) => void> {
  const { render, toast, openSheet, closeSheet } = D;
  const done = () => { commit(); render(); };
  return {
    // ---------------------------------------------------------------- attendance
    "att-squad": (el) => { chooseSquad(D.ctx(), el.dataset.id!); render(); },
    "att-skill": (el) => { const f = att(); f.skills = toggle(f.skills, el.dataset.code!); render(); },
    "att-all": () => { const f = att(); for (const k of Object.keys(f.status)) f.status[k] = "present"; render(); },
    "att-set": (el) => { att().status[el.dataset.id!] = el.dataset.status as AttendanceStatus; render(); },
    "att-again": () => { forms.att = undefined as never; delete forms.att; render({ top: true }); },
    "att-save": () => {
      const c = D.ctx(), s = getState(), f = att();
      const sq = c.data.squads.find((x) => x.id === f.squadId);
      if (!sq || !f.date) { toast("Choose a squad and a date first."); return; }
      const records = Object.entries(f.status as Record<string, AttendanceStatus>).map(([studentId, status]) => ({ studentId, status }));
      const there = records.filter((r) => r.status === "present" || r.status === "late").length;
      markUndo(s, `Recorded attendance: ${sq.name}`);
      const r = submitWrite(s, { key: nextId("k"), kind: "attendance", actorId: c.me.id, at: nowIso(), label: `Register, ${sq.name}, ${f.date}`, payload: { squadId: sq.id, date: f.date, start: f.start, end: f.end, location: f.location, skillCodes: f.skills, records } }, s.ui.noSignal);
      const n = s.queue.length;
      f.done = r === "queued"
        ? { text: `Saved on this device — ${n} waiting to sync`, queued: true, detail: "It will sync when the signal is back, in the order you saved it. Nothing is duplicated." }
        : { text: `Attendance saved for ${sq.name}`, queued: false, detail: `${there} of ${records.length} there. It is in the Activity log.` };
      commit(); render({ top: true });
      toast(f.done.text, { undo: r === "applied" });
    },
    // ---------------------------------------------------------------- record skills
    "rec-squad": (el) => { const f = rec(); f.squad = el.dataset.id ?? ""; f.students = []; render(); },
    "rec-tap": (el) => { const f = rec(); f.students = toggle(f.students, el.dataset.id!); render(); },
    "rec-all": () => { const c = D.ctx(), f = rec(); const pool = f.squad ? squadMembers(c.data, f.squad) : scopedStudents(c.data, c.me); f.students = pool.map((s) => s.id); render(); },
    "rec-none": () => { rec().students = []; render(); },
    "rec-save": () => {
      const c = D.ctx(), s = getState(), f = rec();
      const code = picker("record").code;
      const msg = $("#rec-msg");
      if (!code) { msg!.textContent = "Choose a skill first."; $("#pk-record")?.focus(); return; }
      if (!f.students.length) { msg!.textContent = "Tap at least one student."; return; }
      const sk = c.data.skills.find((k) => k.code === code)!;
      const before = readinessSnapshot(c, f.students);
      markUndo(s, `Recorded a skill: ${sk.parentEn}`);
      const r = submitWrite(s, { key: nextId("k"), kind: "skill", actorId: c.me.id, at: nowIso(), label: `${sk.parentEn}, level ${f.level}`, payload: { studentIds: [...f.students], skillCode: code, level: f.level as Level, note: f.note || undefined, on: DEMO_TODAY } }, s.ui.noSignal);
      const after = readinessSnapshot(D.ctx(), f.students);
      saved.v = { skill: sk.parentEn, level: f.level, queued: r === "queued", items: f.students.map((id: string) => ({ id, name: fullName(c.data.students.find((x) => x.id === id)!), before: before.get(id)!.pct, after: after.get(id)!.pct, ed: before.get(id)!.ed })) };
      f.students = []; f.note = ""; pickers["record"] = { q: "", code: "" };
      commit(); render({ top: true });
      toast(r === "queued" ? `Saved on this device — ${s.queue.length} waiting to sync` : `Saved: ${sk.parentEn}, ${LEVEL_WORD[f.level]}.`, { undo: r === "applied" });
    },
    // ---------------------------------------------------------------- approve
    "ap-tap": (el) => { const f = ap(); f.sel = toggle(f.sel, el.dataset.id!); render(); },
    "ap-all": () => { ap().sel = proposedFor(D.ctx()).map((a) => a.id); render(); },
    "ap-none": () => { ap().sel = []; render(); },
    "ap-approve": () => {
      const c = D.ctx(), s = getState(), f = ap();
      const ids = f.sel.filter((id: string) => proposedFor(c).some((a) => a.id === id));
      if (!ids.length) { toast("Select at least one skill first."); return; }
      change(s, c.me, "Approved skills", `${plural(ids.length, "skill")}`, () => { for (const id of ids) approveAward(s, id, c.me, f.lvl[id] as Level | undefined); }, `Verified by ${c.me.name}`);
      f.sel = []; done(); toast(`Approved ${plural(ids.length, "skill")} under your name.`, { undo: true });
    },
    "ap-reject": () => {
      const c = D.ctx(), s = getState(), f = ap();
      const ids = f.sel.filter((id: string) => proposedFor(c).some((a) => a.id === id));
      if (!ids.length) { toast("Select at least one skill first."); return; }
      change(s, c.me, "Rejected skills", `${plural(ids.length, "skill")}`, () => { for (const id of ids) rejectAward(s, id); });
      f.sel = []; done(); toast(`Rejected ${plural(ids.length, "skill")}. They never counted.`, { undo: true });
    },
    // ---------------------------------------------------------------- results
    "rs-squad": (el) => { chooseResultSquad(D.ctx(), el.dataset.id!); render(); },
    "rs-tap": (el) => { const f = rs(); f.students = toggle(f.students, el.dataset.id!); render(); },
    "rs-more": () => { const f = rs(); f.more = !f.more; render(); },
    "rs-again": () => { const sq = rs().squadId; delete forms.result; if (sq) chooseResultSquad(D.ctx(), sq); render({ top: true }); },
    "rs-save": () => {
      const c = D.ctx(), s = getState(), f = rs();
      const msg = $("#rs-msg");
      if (!f.editionId || !f.students.length) { msg!.textContent = "Choose a competition and at least one student to save."; return; }
      const ed = c.data.editions.find((e) => e.id === f.editionId)!;
      const num = (v: string) => (v === "" || v === undefined ? null : Number(v));
      const rubric: Record<string, number> = {};
      for (const [k, v] of Object.entries(f.rubric as Record<string, string>)) if (v !== "" && Number.isFinite(Number(v))) rubric[k] = Number(v);
      let created = "";
      change(s, c.me, "Recorded a result", ed.name, () => {
        const r = recordResult(s, c.me, { editionId: ed.id, squadId: f.squadId || undefined, entryName: f.entry || "Entry", studentIds: [...f.students], placement: num(f.placement), fieldSize: num(f.field), score: num(f.score) ?? undefined, maxScore: num(f.max) ?? undefined, rubric, awardTitle: f.award || undefined, feedback: f.feedback || undefined });
        created = r.result.id;
      }, f.field === "" ? "Field size not recorded" : undefined);
      f.done = { id: created };
      commit(); render({ top: true });
      toast("Result saved.", { undo: true });
    },
    // ---------------------------------------------------------------- squads
    "sq-pick": (el) => { squadUi().pick[el.dataset.squad!] = el.dataset.edition!; render(); },
    "sq-withdraw": (el) => {
      const c = D.ctx(); const st = c.data.students.find((x) => x.id === el.dataset.student)!;
      openSheet(`Withdraw ${fullName(st)}?`, h`<p class="muted">They leave the squad's list and readiness. Their record and results stay.</p><div class="field"><label for="wd-r">Reason for withdrawal</label><input id="wd-r" type="text" placeholder="e.g. moved to another club"></div><div class="row">${btn("Withdraw", { act: "sq-withdraw-do", data: { squad: el.dataset.squad!, student: st.id }, kind: "danger", ic: "x" })}${btn("Cancel", { act: "close-sheet" })}</div>`);
    },
    "sq-withdraw-do": (el) => {
      const c = D.ctx(), s = getState(); const sq = c.data.squads.find((x) => x.id === el.dataset.squad)!; const st = c.data.students.find((x) => x.id === el.dataset.student)!;
      const why = val("wd-r");
      change(s, c.me, "Withdrew a student from a squad", `${fullName(st)}, ${sq.name}`, () => { const m = s.data.memberships.find((x) => x.squadId === sq.id && x.studentId === st.id); if (m) m.status = "withdrawn"; }, why || undefined);
      closeSheet(); done(); toast(`${st.given} is withdrawn from ${sq.name}.`, { undo: true });
    },
    "copy-cal": (el) => { const t = el.dataset.text!; (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => toast("Calendar link copied. Paste it into your calendar app."), () => { ($("#cal-link") as HTMLInputElement)?.select(); toast("Select the link and copy it."); }); },
    // ---------------------------------------------------------------- flags
    "fl-kind": (el) => { fl().kind = el.dataset.kind ?? ""; render(); },
    "fl-check": () => {
      const c = D.ctx(), s = getState();
      const before = s.data.flags.filter((x) => !x.resolvedOn).length;
      let raised = 0;
      change(s, c.me, "Checked students again", "Students to check on", () => { raised = checkFlagsAgain(s, c.today).length; });
      const after = s.data.flags.filter((x) => !x.resolvedOn).length;
      done();
      const el = $("#fl-status"); if (el) el.textContent = `Checked ${c.data.students.length} students. ${raised} new, ${Math.max(0, before + raised - after)} cleared.`;
      toast(`Checked again: ${raised} new, ${Math.max(0, before + raised - after)} cleared.`);
    },
    "flag-resolve": (el) => openSheet("Mark as dealt with", h`<p class="muted">Say what you did, so the next teacher knows. The flag stays quiet for 30 days unless the facts change.</p><div class="field"><label for="fl-note">What was done?</label><textarea id="fl-note" placeholder="e.g. Talked to Yousef; moving him to the harder mission set"></textarea></div><div class="row">${btn("Mark as dealt with", { act: "flag-resolve-do", data: { id: el.dataset.id! }, kind: "primary", ic: "check" })}${btn("Cancel", { act: "close-sheet" })}</div>`),
    "flag-resolve-do": (el) => {
      const c = D.ctx(), s = getState(); const f = s.data.flags.find((x) => x.id === el.dataset.id)!; const st = c.data.students.find((x) => x.id === f.studentId)!;
      change(s, c.me, "Marked a flag as dealt with", fullName(st), () => resolveFlag(s, f.id, c.me, val("fl-note"), c.today), val("fl-note") || undefined);
      closeSheet(); done(); toast(`${st.given} is marked as dealt with.`, { undo: true });
    },
    // ---------------------------------------------------------------- notes
    "notes-write": () => {
      const c = D.ctx(), s = getState(); const ht = halfTerm(c.today);
      let n = 0;
      change(s, c.me, "Wrote progress notes", ht.label, () => {
        for (const st of scopedStudents(s.data, c.me)) {
          if (!s.data.memberships.some((m) => m.studentId === st.id && m.status === "active" && s.data.squads.find((q) => q.id === m.squadId)?.seasonId === s.data.seasons[s.data.seasons.length - 1].id)) continue;
          for (const note of generateNotes(s.data, st, c.today, () => nextId("pn"))) if (!s.data.notes.some((x) => x.studentId === st.id && x.period === note.period && x.rule === note.rule)) { s.data.notes.push(note); n++; }
        }
      });
      done(); toast(n ? `Wrote ${plural(n, "new note")} for you to check.` : "Every student already has this half-term's notes.", { undo: n > 0 });
    },
    "note-approve": (el) => { const c = D.ctx(), s = getState(); const n = s.data.notes.find((x) => x.id === el.dataset.id)!; change(s, c.me, "Approved a progress note", fullName(c.data.students.find((x) => x.id === n.studentId)!), () => { n.status = "approved"; n.reviewedBy = c.me.id; }); done(); toast("Approved. It goes into the half-term message.", { undo: true }); },
    "note-reject": (el) => { const c = D.ctx(), s = getState(); const n = s.data.notes.find((x) => x.id === el.dataset.id)!; change(s, c.me, "Left out a progress note", fullName(c.data.students.find((x) => x.id === n.studentId)!), () => { n.status = "rejected"; n.reviewedBy = c.me.id; }); done(); toast("Left out. Parents will not see it.", { undo: true }); },
    "note-restore": (el) => { const c = D.ctx(), s = getState(); const n = s.data.notes.find((x) => x.id === el.dataset.id)!; change(s, c.me, "Restored a progress note", fullName(c.data.students.find((x) => x.id === n.studentId)!), () => { n.status = "draft"; n.reviewedBy = undefined; }); done(); },
    "note-edit": (el) => {
      const n = getState().data.notes.find((x) => x.id === el.dataset.id)!;
      openSheet("Edit the note", h`<div class="field"><label for="ne-en">English</label><textarea id="ne-en" style="min-height:140px">${n.textEn}</textarea></div><div class="field"><label for="ne-ar">Arabic</label><textarea id="ne-ar" dir="rtl" lang="ar" style="min-height:140px">${n.textAr}</textarea></div><p class="hint">Keep it to what the data shows. Editing it does not approve it.</p><div class="row">${btn("Save changes", { act: "note-save", data: { id: n.id }, kind: "primary", ic: "check" })}${btn("Cancel", { act: "close-sheet" })}</div>`);
    },
    "note-save": (el) => { const c = D.ctx(), s = getState(); const n = s.data.notes.find((x) => x.id === el.dataset.id)!; const en = val("ne-en"), ar = val("ne-ar"); if (!en) { toast("The English text cannot be empty."); return; } change(s, c.me, "Edited a progress note", fullName(c.data.students.find((x) => x.id === n.studentId)!), () => { n.textEn = en; n.textAr = ar; }); closeSheet(); done(); toast("Note updated.", { undo: true }); },
    // ---------------------------------------------------------------- goals
    "goal-add": (el) => {
      pickers["goal"] = { q: "", code: "" };
      const c = D.ctx();
      openSheet("Add a goal", h`<p class="muted">A goal is a skill and a level to aim for by a date.</p>${skillPicker(c.data.skills, "goal", "Which skill?")}
        <div class="gridform"><div class="field"><label for="gl-l">Target level</label><select id="gl-l">${[1, 2, 3, 4].map((l) => raw(`<option value="${l}"${l === 3 ? " selected" : ""}>${l}: ${LEVEL_WORD[l]}</option>`))}</select></div><div class="field"><label for="gl-d">Target date</label><input id="gl-d" type="date" value="2027-03-15"></div></div>
        <p class="small" role="alert" id="gl-msg"></p><div class="row">${btn("Add goal", { act: "goal-save", data: { student: el.dataset.student! }, kind: "primary", ic: "check" })}${btn("Cancel", { act: "close-sheet" })}</div>`);
    },
    "goal-save": (el) => {
      const c = D.ctx(), s = getState(); const code = picker("goal").code;
      if (!code) { $("#gl-msg")!.textContent = "Choose a skill first."; return; }
      const st = c.data.students.find((x) => x.id === el.dataset.student)!;
      const sk = c.data.skills.find((k) => k.code === code)!;
      change(s, c.me, "Added a goal", fullName(st), () => { s.data.goals.push({ id: nextId("gl"), studentId: st.id, skillCode: code, targetLevel: Number(val("gl-l")) as Level, targetDate: val("gl-d") || "2027-03-15", status: "open", setBy: c.me.id }); }, sk.parentEn);
      closeSheet(); done(); toast("Goal added.", { undo: true });
    },
    "goal-done": (el) => { const c = D.ctx(), s = getState(); const g = s.data.goals.find((x) => x.id === el.dataset.id)!; change(s, c.me, "Marked a goal as achieved", fullName(c.data.students.find((x) => x.id === g.studentId)!), () => { g.status = "achieved"; }); done(); toast("Goal marked as achieved.", { undo: true }); },
    // ---------------------------------------------------------------- competitions
    "comp-suggest": () => {
      const c = D.ctx(); const admin = c.me.role === "admin";
      openSheet(admin ? "Add a competition" : "Suggest a competition", h`<p class="muted">${admin ? "It is added straight away." : "A programme admin reviews suggestions before they are added."} Add its skill requirements and its dates afterwards.</p>
        <div class="field"><label for="cs-n">Name of the competition</label><input id="cs-n" type="text"></div><div class="field"><label for="cs-o">Organiser</label><input id="cs-o" type="text"></div>
        <div class="gridform"><div class="field"><label for="cs-d">Subject</label><select id="cs-d">${["Coding", "Robotics", "AI", "Engineering", "Science", "Design", "Collaboration"].map((x) => raw(`<option>${x}</option>`))}</select></div><div class="field"><label for="cs-t">Level</label><select id="cs-t"><option value="school">School</option><option value="inter_school" selected>Inter-school</option><option value="emirate">Emirate</option><option value="national">National</option><option value="international">International</option></select></div><div class="field"><label for="cs-f">Format</label><select id="cs-f"><option value="team">Team</option><option value="individual">Individual</option></select></div></div>
        <div class="field"><label for="cs-x">Why it is a good fit <span class="tag outline">optional</span></label><textarea id="cs-x"></textarea></div><p class="small" role="alert" id="cs-msg"></p>
        <div class="row">${btn(admin ? "Add competition" : "Send suggestion", { act: "comp-save", kind: "primary", ic: "check" })}${btn("Cancel", { act: "close-sheet" })}</div>`);
    },
    "comp-save": () => {
      const c = D.ctx(), s = getState(); const name = val("cs-n");
      if (!name) { $("#cs-msg")!.textContent = "Give the competition a name."; return; }
      change(s, c.me, c.me.role === "admin" ? "Added a competition" : "Suggested a competition", name, () => { suggestCompetition(s, c.me, { name, organiser: val("cs-o") || "Not set", discipline: val("cs-d") as never, tier: val("cs-t") as never, format: val("cs-f") as never, note: val("cs-x") || undefined }); });
      closeSheet(); done(); toast(c.me.role === "admin" ? "Competition added." : "Sent to the programme admin as a suggestion.", { undo: true });
    },
    "comp-approve": (el) => { const c = D.ctx(), s = getState(); const x = s.data.competitions.find((k) => k.id === el.dataset.id)!; change(s, c.me, "Approved a competition", x.name, () => { x.status = "active"; }); done(); toast(`${x.name} is approved. Add its skills and dates next.`, { undo: true }); },
    "comp-decline": (el) => { const c = D.ctx(), s = getState(); const x = s.data.competitions.find((k) => k.id === el.dataset.id)!; change(s, c.me, "Declined a competition", x.name, () => { s.data.competitions = s.data.competitions.filter((k) => k.id !== x.id); }); done(); toast("Suggestion declined.", { undo: true }); },
    "req-add": (el) => {
      const c = D.ctx(), s = getState(); const f = cf(); const key = "req-" + el.dataset.comp + (el.dataset.edition ?? ""); const code = picker(key).code;
      if (!code) { $("#rq-msg")!.textContent = "Pick a skill first."; return; }
      const sk = c.data.skills.find((k) => k.code === code)!;
      change(s, c.me, "Set a skill requirement", sk.parentEn, () => setRequirement(s, el.dataset.comp!, el.dataset.edition || null, code, Number(f.reqLevel) as Level, Number(f.reqWeight) || 1, !!f.reqCore), `Level ${f.reqLevel}, weight ${f.reqWeight}${f.reqCore ? ", essential" : ""}`);
      pickers[key] = { q: "", code: "" }; done(); toast(`${sk.parentEn} added.`, { undo: true });
    },
    "req-remove": (el) => { const c = D.ctx(), s = getState(); const sk = c.data.skills.find((k) => k.code === el.dataset.code)!; change(s, c.me, "Removed a skill requirement", sk.parentEn, () => removeRequirement(s, el.dataset.comp!, el.dataset.edition || null, sk.code)); done(); toast(el.dataset.edition ? "Removed for this event only." : "Removed from the competition.", { undo: true }); },
    "req-restore": (el) => { const c = D.ctx(), s = getState(); const sk = c.data.skills.find((k) => k.code === el.dataset.code)!; change(s, c.me, "Put back a skill requirement", sk.parentEn, () => { s.data.requirements = s.data.requirements.filter((r) => !(r.competitionId === el.dataset.comp && r.editionId === el.dataset.edition && r.skillCode === sk.code)); }); done(); },
    "ed-add": (el) => {
      openSheet("Add an event (edition)", h`<p class="muted">Each year's event is an edition. It uses the competition's skill requirements unless you change them for this event.</p>
        <div class="field"><label for="ea-n">Name of the event</label><input id="ea-n" type="text" placeholder="e.g. Young Coders Cup 2027"></div>
        <div class="gridform"><div class="field"><label for="ea-s">Starts</label><input id="ea-s" type="date"></div><div class="field"><label for="ea-e">Ends</label><input id="ea-e" type="date"></div><div class="field"><label for="ea-v">Venue</label><input id="ea-v" type="text"></div><div class="field"><label for="ea-f">Entry fee (AED)</label><input id="ea-f" type="number" min="0" value="0"></div><div class="field"><label for="ea-y1">Lowest year</label><input id="ea-y1" type="number" min="1" max="13" value="7"></div><div class="field"><label for="ea-y2">Highest year</label><input id="ea-y2" type="number" min="1" max="13" value="12"></div></div>
        <p class="small" role="alert" id="ea-msg"></p><div class="row">${btn("Add event", { act: "ed-save", data: { comp: el.dataset.comp! }, kind: "primary", ic: "check" })}${btn("Cancel", { act: "close-sheet" })}</div>`);
    },
    "ed-save": (el) => {
      const c = D.ctx(), s = getState(); const comp = c.data.competitions.find((x) => x.id === el.dataset.comp)!; const name = val("ea-n"), st = val("ea-s"), en = val("ea-e") || st;
      if (!name || !st) { $("#ea-msg")!.textContent = "Give the event a name and a start date."; return; }
      const edId = `e-n${s.seq + 1}`;
      change(s, c.me, "Added an event", name, () => { nextId("e"); s.data.editions.push({ id: edId, competitionId: comp.id, seasonId: s.data.seasons[s.data.seasons.length - 1].id, name, tier: comp.tier, startsOn: st, endsOn: en < st ? st : en, venue: val("ea-v") || "To be confirmed", fee: Number(val("ea-f")) || 0, expectedField: null, yearMin: Number(val("ea-y1")) || null, yearMax: Number(val("ea-y2")) || null }); });
      closeSheet(); commit(); location.hash = `#edition-${edId}`; toast("Event added. Enter a squad to see clashes and who is ready.", { undo: true });
    },
    "ed-enter": (el) => { const c = D.ctx(), s = getState(); const sqId = (document.getElementById("ed-sq") as HTMLSelectElement).value; const sq = c.data.squads.find((x) => x.id === sqId)!; const ed = c.data.editions.find((e) => e.id === el.dataset.id)!; change(s, c.me, "Entered a squad in an event", `${sq.name}, ${ed.name}`, () => { s.data.targets.push({ squadId: sqId, editionId: ed.id }); }); done(); toast(`${sq.name} is entered. Check the clashes below.`, { undo: true }); },
    "kit-request": (el) => openSheet("Request kit for this event", h`<p class="muted">An admin decides on kit requests and issues the kit.</p><div class="field"><label for="kr-t">What do you need, and when?</label><textarea id="kr-t" placeholder="e.g. Two robotics kits and the field mat, collected the Friday before"></textarea></div><p class="small" role="alert" id="kr-msg"></p><div class="row">${btn("Send request", { act: "kit-save", data: { id: el.dataset.id! }, kind: "primary", ic: "check" })}${btn("Cancel", { act: "close-sheet" })}</div>`),
    "kit-save": (el) => { const c = D.ctx(), s = getState(); const text = val("kr-t"); if (!text) { $("#kr-msg")!.textContent = "Say what you need."; return; } const ed = c.data.editions.find((e) => e.id === el.dataset.id)!; change(s, c.me, "Requested kit", ed.name, () => { s.data.kitRequests.push({ id: nextId("kr"), requestedBy: c.me.id, editionId: ed.id, text, status: "open", on: c.today }); }, text); closeSheet(); done(); toast("Kit request sent to the programme admin.", { undo: true }); },
    // ---------------------------------------------------------------- messages (drafting)
    "msg-toggle": () => { const f = mf(); f.open = !f.open; f.saved = ""; render(); },
    "msg-squad": (el) => { const f = mf(); f.squadIds = NEGATIVE_TYPES.has(f.type) ? [el.dataset.id!] : toggle(f.squadIds, el.dataset.id!); f.studentId = ""; render(); },
    "msg-save": () => {
      const c = D.ctx(), s = getState(), f = mf(); const neg = NEGATIVE_TYPES.has(f.type); const msg = $("#mg-msg");
      if (!f.squadIds.length) { msg!.textContent = "Choose a squad first."; return; }
      if (neg && !f.studentId) { msg!.textContent = "Choose the student this is about."; return; }
      const ids = neg ? [f.studentId] : [...new Set(f.squadIds.flatMap((id: string) => squadMembers(c.data, id).map((x) => x.id)))] as string[];
      const needsEd = ["selection_notice", "logistics", "consent_request", "result_notification"].includes(f.type);
      let m: { id: string; status: string } | undefined;
      change(s, c.me, neg ? "Prepared a message for personal sending" : "Drafted a message", f.type.replace("_", " "), () => { m = createMessage(s, c.me, { type: f.type, squadIds: f.squadIds, studentIds: ids, editionId: needsEd ? f.editionId : undefined, variables: vars(f) }, nowIso()); }, `${audience(s, ids).length} families`);
      f.saved = m!.id; f.open = false; done(); window.scrollTo(0, 0);
      toast(neg ? "Prepared for personal sending. The platform will not send it." : "Saved as a draft. It waits for an approver.", { undo: true });
    },
    "msg-sent": (el) => { const c = D.ctx(), s = getState(); const m = s.data.messages.find((x) => x.id === el.dataset.id)!; change(s, c.me, "Marked a message as sent personally", m.title, () => { m.status = "completed"; m.handoffSentBy = c.me.id; for (const dl of s.data.deliveries.filter((x) => x.messageId === m.id)) { dl.status = "sent"; dl.sentAt = nowIso(); } }); done(); toast("Marked as sent. Thank you for speaking to the family.", { undo: true }); },
    // ---------------------------------------------------------------- skill picker
    "pick-skill": (el) => {
      const s = getState(); const id = el.dataset.picker!; picker(id).code = el.dataset.code!;
      const sel = document.getElementById(`pick-sel-${id}`); if (sel) sel.innerHTML = pickedHtml(s.data.skills, id).v;
      const res = document.getElementById(`pick-res-${id}`); if (res) res.innerHTML = "";
      picker(id).q = "";
      const inp = document.getElementById(`pk-${id}`) as HTMLInputElement | null; if (inp) inp.value = "";
    },
  };
}

/** Typing and choosing in the teacher forms. Returns true when the event was handled. */
export function teacherInput(el: HTMLInputElement | HTMLSelectElement, D: Deps, kind: string, isChange: boolean): boolean {
  const s = getState();
  if (kind === "skillpick") { const id = el.dataset.picker!; picker(id).q = el.value; const res = document.getElementById(`pick-res-${id}`); if (res) res.innerHTML = pickResults(s.data.skills, id).v; return true; }
  if (kind === "form") {
    const f = (forms[el.dataset.form!] ??= {});
    const v = (el as HTMLInputElement).type === "checkbox" ? (el as HTMLInputElement).checked : el.dataset.num ? Number(el.value) : el.value;
    f[el.dataset.key!] = v;
    if (el.dataset.rerender && !isChange) D.render();
    return true;
  }
  if (kind === "rubric") { rs().rubric[el.dataset.key!] = el.value; return true; }
  if (kind === "aplevel") { ap().lvl[el.dataset.id!] = Number(el.value); return true; }
  if (kind === "reqedit" && isChange) {
    const c = D.ctx(); const code = el.dataset.code!; const edId = el.dataset.edition || null;
    const ed = edId ? c.data.editions.find((e) => e.id === edId)! : null;
    const compId = el.dataset.comp!;
    const cur = (ed ? c.data.requirements.find((r) => r.competitionId === compId && r.editionId === edId && r.skillCode === code) : undefined) ?? c.data.requirements.find((r) => r.competitionId === compId && r.editionId === null && r.skillCode === code)!;
    let { level, weight, core } = cur;
    if (el.dataset.field === "level") level = Number(el.value) as Level; else if (el.dataset.field === "weight") weight = Math.max(0.5, Number(el.value) || 1); else core = (el as HTMLInputElement).checked;
    const sk = c.data.skills.find((k) => k.code === code)!;
    change(s, c.me, "Changed a skill requirement", sk.parentEn, () => setRequirement(s, compId, edId, code, level, weight, core), `${edId ? "For this event: " : ""}level ${level}, weight ${weight}${core ? ", essential" : ""}`);
    commit(); D.render(); D.toast(`${sk.parentEn} updated.`, { undo: true });
    return true;
  }
  return false;
}
void esc; void icon; void mySquads;
