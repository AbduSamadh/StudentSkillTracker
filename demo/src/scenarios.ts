export interface Scenario {
  id: string;
  group: "Teacher" | "Programme admin" | "School leader" | "Parent" | "Student";
  persona: string;
  title: string;
  blurb: string;
  route: string;
  steps: string[];
  phase: 1 | 2 | 3 | 4;
}
const S = (id: string, group: Scenario["group"], persona: string, title: string, blurb: string, route: string, steps: string[], phase: Scenario["phase"]): Scenario => ({ id, group, persona, title, blurb, route, steps, phase });

export const SCENARIOS: Scenario[] = [
  S("T1", "Teacher", "p-sara", "Start of day", "Home shows what needs attention and your squads with their next event.", "home", ["Read what needs attention", "Check each squad's next event", "Open Robotics A"], 1),
  S("T2", "Teacher", "p-sara", "Take attendance, with and without signal", "Mark one student absent and one late, save, then take a register with no signal and watch it sync.", "attendance", ["Pick Robotics A", "Mark Leen absent and one student late", "Save attendance", "Turn on Simulate no signal, take another register, save", "Turn the signal back on and watch it sync"], 2),
  S("T3", "Teacher", "p-sara", "Record a skill", "Pick a skill in everyday words, choose a level, tap students, save. Readiness updates.", "record-skills", ["Search for a skill, e.g. loops", "Pick a level", "Tap the students", "Save and read the readiness change"], 2),
  S("T4", "Teacher", "p-sara", "Approve skills", "Batch-approve rubric suggestions, change one level, reject one, countersign Aarav's self-assessment.", "approve-skills", ["Select all suggestions", "Change one level", "Reject one", "Approve the rest, then countersign Aarav's"], 2),
  S("T5", "Teacher", "p-sara", "Record a competition result", "Enter rubric scores, then leave the field size empty and see the data-quality flag.", "results", ["Pick Robotics A and the event", "Enter place and judges' scores", "Leave field size empty", "Save and read the data-quality flag"], 2),
  S("T6", "Teacher", "p-sara", "Squad readiness", "Robotics A for the qualifier: who is ready, the shared gap list and the suggested session focus.", "squad-sq-roboA", ["Open the Robotics A page", "Pick the National Final and the qualifier", "Read the shared gap list", "Read the clusters and suggested focus"], 2),
  S("T7", "Teacher", "p-sara", "Why is Hamda not ready?", "Open Hamda's profile and read exactly why her score is what it is, award by award.", "student-st-hamda-readiness", ["Open Hamda's profile", "Choose Readiness", "Pick the National Final", "Read Why this score"], 1),
  S("T8", "Teacher", "p-sara", "Students to check on", "Yousef (progress has stalled), with the rule and the facts. Aarav (ready for more challenge) shows for his coach, Daniel.", "flags", ["Filter by kind", "Read the rule and facts for Yousef", "Mark one dealt with", "Check again now"], 2),
  S("T9", "Teacher", "p-sara", "Progress notes", "Write notes for this half-term, edit one, approve, and leave one out.", "notes", ["Write notes for this half-term", "Edit one", "Approve one", "Don't use another"], 2),
  S("T10", "Teacher", "p-sara", "Write a parent message", "Logistics for the qualifier waits for an approver. An attendance concern becomes a personal handoff. (Release comes in the families build.)", "messages", ["Write a message and pick Logistics", "Pick the squad and the competition", "Fill in the times and what to bring", "Save as a draft", "Try an attendance concern"], 3),
  S("T11", "Teacher", "p-daniel", "Suggest a competition, request kit", "Suggest a competition to the admin, and ask for kit for an event.", "competitions", ["Suggest a competition", "Open an event", "Request kit for it"], 2),
  S("A1", "Programme admin", "p-omar", "Release a parent message", "Preview with real families, release under your name, then read the delivery log.", "messages", ["Open Sara's draft", "Read the preview", "Release", "Export the delivery log"], 3),
  S("A2", "Programme admin", "p-omar", "Approve a new template version", "Approve the new logistics wording and see it used.", "templates", ["Open the draft version", "Approve", "Preview a message"], 3),
  S("A3", "Programme admin", "p-omar", "Import students from a CSV", "Use the sample file, preview what changes, fix the mapping, apply.", "imports", ["Use the sample file", "Read the preview", "Fix the error row", "Apply"], 4),
  S("A4", "Programme admin", "p-omar", "Competitions and clashes", "Approve Daniel's suggestion, add an edition, set requirements, see the clashes.", "competitions", ["Approve Daniel's suggestion", "Open a competition and add an event", "Set skill requirements", "Enter a squad and read the clashes"], 2),
  S("A5", "Programme admin", "p-omar", "Equipment", "Issue kit for an event, return it as needing repair, see the reorder and service flags.", "equipment", ["Issue kit", "Return it", "Read the flags"], 4),
  S("A6", "Programme admin", "p-omar", "Budget", "Add a line and see it waiting for the leader.", "budget", ["Add a line", "See it waiting"], 4),
  S("A7", "Programme admin", "p-omar", "School setup", "Users, settings and the Activity log with filters.", "school-setup", ["Read the settings", "Open the Activity log"], 4),
  S("L1", "School leader", "p-mariam", "The six numbers", "Participation, skills coverage, spend, next 30 days, students to check on and year-on-year, each with its base.", "home", ["Read the six numbers", "See which is withheld, and why", "Open the year-on-year"], 1),
  S("L2", "School leader", "p-mariam", "Approve or reject spending", "Decide the two waiting budget lines, with a note.", "budget", ["Open the waiting lines", "Approve one", "Reject one with a note"], 4),
  S("L3", "School leader", "p-mariam", "Emergency broadcast", "Reason, English and Arabic text, audience, preview, send.", "emergency", ["Give a reason", "Write the text", "Pick the audience", "Send"], 3),
  S("L4", "School leader", "p-mariam", "Generate the reports", "Run every report and download it.", "reports", ["Open Reports", "View one", "Download PDF and CSV"], 4),
  S("L5", "School leader", "p-mariam", "Subject access export", "Everything held about one student, as a JSON file.", "student-st-hamda", ["Open a student", "Export", "Read the time it took"], 4),
  S("P1", "Parent", "p-falasi", "Parent home", "A card per child: next event, anything needing a reply, skills confirmed. Opens in Arabic.", "home", ["Read the card for Hamda", "Read the card for Saeed", "Spot what needs a reply"], 1),
  S("P2", "Parent", "p-falasi", "Give travel consent", "Say yes to travel for the National Final. The teacher sees it.", "home", ["Open the request", "Give consent"], 3),
  S("P3", "Parent", "p-falasi", "Withdraw media consent for Saeed", "The next generated report shows him under an alias.", "home", ["Open consents", "Withdraw", "Generate a report"], 3),
  S("P4", "Parent", "p-falasi", "Messages inbox", "Open a message in Arabic and see it marked as read.", "inbox", ["Open the inbox", "Open a message"], 3),
  S("P5", "Parent", "p-falasi", "Contact preferences", "Channel, language, and stopping celebration messages.", "preferences", ["Pick a channel", "Stop celebration messages"], 3),
  S("P6", "Parent", "p-priya", "English, Arabic and back", "Switch language and see the whole portal turn right to left.", "family", ["Switch to Arabic", "Switch back"], 3),
  S("S1", "Student", "p-aarav", "My skills", "Skills in plain words, competitions Aarav is ready for, nearly there, and a self-assessment.", "home", ["Read my skills", "See what I am ready for", "Record a self-assessment"], 1),
  S("S2", "Student", "p-leen", "Portal closed in Year 8", "Leen sees why the portal is closed and what happens next.", "home", ["Read the message"], 1),
];
export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id);
export const READY_NOW = new Set(SCENARIOS.filter((s) => s.phase <= 2 && !["A5", "A6", "A7"].includes(s.id)).map((s) => s.id));
export const PHASE_NAME: Record<number, string> = { 1: "", 2: "Teacher work build", 3: "Families and messages build", 4: "Admin and reports build" };
