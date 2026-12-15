/** Data shapes for the working model. Everything is plain JSON so it can live in localStorage. */

export type Domain = "Coding" | "Robotics" | "AI" | "Engineering" | "Science" | "Design" | "Collaboration";
export type Tier = "school" | "inter_school" | "emirate" | "national" | "international";
export type Level = 1 | 2 | 3 | 4;
export type Lang = "en" | "ar";
export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string; // YYYY-MM-DDTHH:mm (demo time, Asia/Dubai)

export interface Skill {
  code: string;
  domain: Domain;
  strand: string;
  name: string;
  parentEn: string;
  parentAr: string;
  typicalYear: number | null;
  refs: string[];
}

export interface Student {
  id: string;
  misId: string;
  given: string;
  family: string;
  nameAr?: string;
  year: number;
  gender: "F" | "M";
  dob: ISODate;
  house: string;
  enrolledOn: ISODate;
  guardianIds: string[]; // primary contact first
  status: "active" | "left";
}

export interface Guardian {
  id: string;
  name: string;
  nameAr?: string;
  email: string;
  phone: string;
  whatsapp?: string;
  lang: Lang;
  channel: "whatsapp" | "email" | "in_app";
  relationship: string;
  optOuts: string[]; // message types the family has stopped
  /** Has a parent-portal login (the last step of the channel chain). */
  portal?: boolean;
  quiet?: { start: string; end: string };
}

export interface Season {
  id: string;
  name: string;
  startsOn: ISODate;
  endsOn: ISODate;
  budget: number;
  /** Planned allocation per budget category for the season. */
  allocations?: Record<string, number>;
}

export interface ExamWindow {
  id: string;
  name: string;
  startsOn: ISODate;
  endsOn: ISODate;
  years: number[]; // empty = every year group
}

export interface Competition {
  id: string;
  name: string;
  nameAr: string;
  organiser: string;
  discipline: Domain;
  tier: Tier;
  format: "team" | "individual";
  typicalField: number;
  status: "active" | "proposed";
  proposedBy?: string;
  note?: string;
}

export interface RubricCriterion {
  key: string;
  label: string;
  max: number;
  skillCode: string;
  levelIfMet: Level;
  threshold: number;
}

export interface Edition {
  id: string;
  competitionId: string;
  seasonId: string;
  name: string;
  nameAr?: string;
  venueAr?: string;
  tier: Tier;
  startsOn: ISODate;
  endsOn: ISODate;
  venue: string;
  fee: number;
  expectedField: number | null;
  yearMin: number | null;
  yearMax: number | null;
  regOpens?: ISODate;
  regCloses?: ISODate;
  stage?: string;
  rubric?: RubricCriterion[];
  registrationUrl?: string;
}

export interface Requirement {
  id: string;
  competitionId: string;
  editionId: string | null; // null = set on the competition, inherited by every event
  skillCode: string;
  level: Level;
  weight: number;
  core: boolean;
  removed: boolean;
}

export interface Squad {
  id: string;
  name: string;
  nameAr?: string;
  seasonId: string;
  discipline: Domain;
  coachId: string; // person id
}
export interface Membership {
  squadId: string;
  studentId: string;
  joinedOn: ISODate;
  role: string;
  reserve: boolean;
  status: "active" | "withdrawn";
}
export interface TargetEdition {
  squadId: string;
  editionId: string;
}

export type AwardSource = "teacher" | "rubric" | "artefact" | "self";
export type AwardStatus = "verified" | "proposed" | "rejected" | "revoked";
export interface Award {
  id: string;
  studentId: string;
  skillCode: string;
  level: Level;
  on: ISODate;
  source: AwardSource;
  status: AwardStatus;
  proposedBy: string;
  verifiedBy?: string;
  note?: string;
  resultId?: string;
  criterion?: string;
}

export interface TrainingSession {
  id: string;
  squadId: string;
  date: ISODate;
  start: string;
  end: string;
  location: string;
  skillCodes: string[];
  createdBy: string;
}
export type AttendanceStatus = "present" | "late" | "absent" | "excused";
export interface AttendanceRecord {
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
}

export interface Result {
  id: string;
  editionId: string;
  squadId?: string;
  entryName: string;
  studentIds: string[];
  placement: number | null;
  fieldSize: number | null;
  rubric: Record<string, number>;
  awardTitle?: string;
  index: number | null;
  flags: string[];
  releasedOn?: ISODate;
  recordedBy: string;
  score?: number;
  maxScore?: number;
  feedback?: string;
}

export interface Asset {
  id: string;
  tag: string;
  name: string;
  category: string;
  unitCost?: number;
  purchasedOn?: ISODate;
  serviceDueOn?: ISODate;
  calibrationDueOn?: ISODate;
  condition: "new" | "good" | "fair" | "needs_repair" | "lost" | "retired";
  consumable: boolean;
  quantity?: number;
  reorderAt?: number;
}
export interface Loan {
  id: string;
  assetId: string;
  editionId?: string;
  squadId?: string;
  quantity: number;
  issuedOn: ISODate;
  dueBackOn: ISODate;
  returnedOn?: ISODate;
  returnCondition?: Asset["condition"];
  notes?: string;
}
export interface KitRequest {
  id: string;
  requestedBy: string;
  editionId: string;
  text: string;
  status: "open" | "approved" | "declined" | "fulfilled";
  on: ISODate;
}

export interface BudgetLine {
  id: string;
  seasonId: string;
  editionId?: string;
  category: "entry_fee" | "transport" | "kit" | "cover" | "accommodation" | "other";
  description: string;
  planned: number;
  actual?: number;
  status: "proposed" | "approved" | "rejected";
  proposedBy: string;
  decidedBy?: string;
  decidedOn?: ISODate;
  note?: string;
}

export interface Template {
  id: string;
  key: string;
  type: string;
  version: number;
  status: "approved" | "draft" | "retired";
  subjectEn: string;
  bodyEn: string;
  subjectAr: string;
  bodyAr: string;
  approvedBy?: string;
  draftNote?: string;
}

export type DeliveryStatus =
  | "pending"
  | "held_quiet_hours"
  | "throttled"
  | "blocked_consent"
  | "blocked_opt_out"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "no_contact"
  | "cancelled";
export interface Message {
  id: string;
  type: string;
  title: string;
  status: "draft" | "released" | "completed" | "cancelled" | "manual_handoff";
  createdBy: string;
  createdOn: ISODateTime;
  editionId?: string;
  squadIds: string[];
  studentIds: string[];
  variables: Record<string, string>;
  releasedBy?: string;
  releasedOn?: ISODateTime;
  handoffSentBy?: string;
  reason?: string;
  previewedAt?: ISODateTime;
  audience?: string;
  emergency?: boolean;
}
export interface Delivery {
  id: string;
  messageId: string;
  guardianId: string;
  studentIds: string[];
  lang: Lang;
  planned: "whatsapp" | "email" | "in_app";
  used?: "whatsapp" | "email" | "in_app";
  attempts: string[];
  status: DeliveryStatus;
  sentAt?: ISODateTime;
  deliveredAt?: ISODateTime;
  openedAt?: ISODateTime;
  error?: string;
  subject: string;
  body: string;
  subjectAlt?: string;
  bodyAlt?: string;
  readInPortal?: boolean;
}

export type ConsentPurpose = "media" | "travel" | "fee_authorisation" | "communications" | "data_processing";
export interface Consent {
  id: string;
  studentId: string;
  guardianId?: string;
  purpose: ConsentPurpose;
  editionId?: string;
  decision: "granted" | "declined";
  decidedOn: ISODateTime;
  withdrawnOn?: ISODateTime;
  method: string;
  version?: number;
  by?: string;
}
export interface ConsentRequest {
  id: string;
  studentId: string;
  guardianId: string;
  purpose: ConsentPurpose;
  editionId: string;
  askedOn: ISODate;
  status: "open" | "granted" | "declined";
  fee?: number;
}

export type FlagKind = "plateau" | "stretch" | "attendance";
export interface Flag {
  id: string;
  studentId: string;
  kind: FlagKind;
  rule: string;
  explanation: string;
  facts: Record<string, unknown>;
  raisedOn: ISODate;
  resolvedOn?: ISODate;
  resolvedBy?: string;
  note?: string;
}

export interface ProgressNote {
  id: string;
  studentId: string;
  period: string;
  rule: string;
  claim: "measured" | "inferred";
  textEn: string;
  textAr: string;
  status: "draft" | "approved" | "rejected";
  reviewedBy?: string;
}

export interface Goal {
  id: string;
  studentId: string;
  skillCode: string;
  targetLevel: Level;
  targetDate: ISODate;
  status: "open" | "achieved" | "dropped";
  setBy: string;
}

export type Role = "teacher" | "admin" | "leader" | "parent" | "student";
export interface Person {
  id: string;
  name: string;
  nameAr?: string;
  role: Role;
  roleLabel: string;
  alsoParent?: boolean; // teacher who is also a parent
  guardianId?: string;
  studentId?: string;
  lang: Lang;
  blurb: string;
}

export interface ActivityEntry {
  id: string;
  at: ISODateTime;
  actorId: string;
  actorName: string;
  action: string;
  subject: string;
  detail?: string;
}

export interface Settings {
  readinessThreshold: number; // 0..1
  plateauDays: number;
  attendanceConcern: number; // 0..1
  quietStart: string;
  quietEnd: string;
  weeklyCap: number;
  minBasePercent: number;
  minCell: number;
  studentPortalMinYear: number;
  tierWeights: Record<Tier, number>;
  inspectionStrands: Record<string, Domain[]>;
}

export interface Dataset {
  school: { name: string; nameAr: string; code: string };
  settings: Settings;
  skills: Skill[];
  people: Person[];
  students: Student[];
  guardians: Guardian[];
  seasons: Season[];
  examWindows: ExamWindow[];
  competitions: Competition[];
  editions: Edition[];
  requirements: Requirement[];
  squads: Squad[];
  memberships: Membership[];
  targets: TargetEdition[];
  awards: Award[];
  sessions: TrainingSession[];
  attendance: AttendanceRecord[];
  results: Result[];
  assets: Asset[];
  loans: Loan[];
  kitRequests: KitRequest[];
  budget: BudgetLine[];
  templates: Template[];
  messages: Message[];
  deliveries: Delivery[];
  consents: Consent[];
  consentRequests: ConsentRequest[];
  flags: Flag[];
  notes: ProgressNote[];
  goals: Goal[];
}

export interface OutboxItem {
  id: string;
  at: ISODateTime;
  channel: "whatsapp" | "email" | "sms" | "portal" | "calendar";
  to: string;
  lang: Lang;
  status: string;
  subject: string;
  body: string;
  read: boolean;
}

export interface UiState {
  personId: string;
  lang: Lang;
  ticks: Record<string, boolean>;
  scenario?: string;
  scenarioDismissed?: boolean;
  noSignal: boolean;
  step?: number;
  coachOpen?: boolean;
  clock?: string;
}

export interface State {
  v: number;
  data: Dataset;
  activity: ActivityEntry[];
  outbox: OutboxItem[];
  ui: UiState;
  seq: number;
  /** Writes captured with no signal, waiting to sync, in order. */
  queue: Write[];
  /** Idempotency keys already applied. Replaying a key never changes anything. */
  ledger: string[];
}

export interface AttendancePayload { squadId: string; date: ISODate; start: string; end: string; location: string; skillCodes: string[]; records: { studentId: string; status: AttendanceStatus }[] }
export interface SkillPayload { studentIds: string[]; skillCode: string; level: Level; note?: string; on: ISODate }
export type Write =
  | { key: string; kind: "attendance"; actorId: string; at: ISODateTime; label: string; payload: AttendancePayload }
  | { key: string; kind: "skill"; actorId: string; at: ISODateTime; label: string; payload: SkillPayload };
