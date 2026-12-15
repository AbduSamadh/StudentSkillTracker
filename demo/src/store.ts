/**
 * State for one viewer's private sandbox. Lives in localStorage under one key (try/catch, with an
 * in-memory fallback). Every read of a student record and every change appends to the Activity log.
 * Everything the model "sends" goes to the Outbox. One level of undo for the last change.
 */
import type { ActivityEntry, ISODateTime, OutboxItem, Person, State, Student } from "./types";
import { DEMO_TIME, DEMO_TODAY } from "./logic/dates";
import { buildSeed, SEED_VERSION } from "./seed/build";

const KEY = "stem-skills-tracker-demo-v1";
let state: State = buildSeed();
let undoSnap: { label: string; json: string; by: string } | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
let memoryCopy: string | null = null; // fallback when localStorage is blocked
const bootedAt = typeof performance !== "undefined" ? performance.now() : 0;

export const getState = () => state;
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };
export const notify = () => listeners.forEach((f) => f());

/** The model's clock: the fixed demo date, 08:30, then running on from there while the page is open. */
export function nowIso(): ISODateTime {
  const mins = Math.floor(((typeof performance !== "undefined" ? performance.now() : 0) - bootedAt) / 60000);
  const [h, m] = DEMO_TIME.split(":").map(Number);
  const t = h * 60 + m + mins;
  return `${DEMO_TODAY}T${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function load(): State {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    const src = raw ?? memoryCopy;
    if (src) {
      const s = JSON.parse(src) as State;
      if (s.v === SEED_VERSION && s.data && s.ui) { state = s; return state; }
    }
  } catch { /* private window or blocked storage: start from the seed */ }
  state = buildSeed();
  return state;
}

function writeNow() {
  const json = JSON.stringify(state);
  memoryCopy = json;
  try { localStorage.setItem(KEY, json); } catch { /* quota or blocked: the in-memory copy still works for this visit */ }
}
export function save() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(writeNow, 150);
}
export function flushSave() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; } writeNow(); }

export function reset() {
  state = buildSeed();
  undoSnap = null;
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  memoryCopy = null;
  notify();
}
export function replaceState(s: State) { state = s; }

export const nextId = (p: string) => `${p}${++state.seq}`;
export const person = (id: string = state.ui.personId): Person => state.data.people.find((p) => p.id === id)!;

// ---------------------------------------------------------------- activity log (pure helpers take the state so tests can use them)
export function logActivity(s: State, actor: Person, action: string, subject: string, detail?: string): ActivityEntry {
  const e: ActivityEntry = { id: `ac${++s.seq}`, at: nowIso(), actorId: actor.id, actorName: actor.name, action, subject, detail };
  s.activity.push(e);
  return e;
}
/** Opening a student's record is a read of personal data, so it is logged. */
export function readStudentRecord(s: State, actor: Person, studentId: string): Student | undefined {
  const st = s.data.students.find((x) => x.id === studentId);
  if (st) logActivity(s, actor, "Viewed student record", `${st.given} ${st.family}`, `School ID ${st.misId}`);
  return st;
}
/** Run a change, record it in the Activity log, and keep one undo step. */
export function markUndo(s: State, label: string) {
  undoSnap = { label, by: s.ui.personId, json: JSON.stringify({ data: s.data, activity: s.activity, outbox: s.outbox, queue: s.queue, ledger: s.ledger }) };
}
export function change<T>(s: State, actor: Person, action: string, subject: string, fn: () => T, detail?: string): T {
  markUndo(s, `${action}: ${subject}`);
  const out = fn();
  logActivity(s, actor, action, subject, detail);
  return out;
}
export const clearUndo = () => { undoSnap = null; };
export function undoLast(): string | null {
  if (!undoSnap || undoSnap.by !== state.ui.personId) return null;
  const snap = JSON.parse(undoSnap.json);
  Object.assign(state, snap);
  const label = undoSnap.label;
  undoSnap = null;
  save(); notify();
  return label;
}
export const canUndo = () => !!undoSnap;

// ---------------------------------------------------------------- outbox
export function sendToOutbox(s: State, item: Omit<OutboxItem, "id" | "at" | "read">): OutboxItem {
  const o: OutboxItem = { id: `ob${++s.seq}`, at: nowIso(), read: false, ...item };
  s.outbox.unshift(o);
  return o;
}
export const unreadOutbox = (s: State) => s.outbox.filter((o) => !o.read).length;

/** Commit a change made by the UI: persist, then tell the views to render again. */
export function commit() { save(); notify(); }
