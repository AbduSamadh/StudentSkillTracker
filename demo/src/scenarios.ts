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
  S("T10", "Teacher", "p-sara", "Write a parent message", "Logistics for the qualifier waits for an approver. A concern about one student becomes a personal handoff.", "messages", ["Write a message: Event reminder for Robotics A and B", "Read it in English and Arabic", "Save as a draft", "Try an attendance concern, or a worried line about one student"], 3),
  S("T11", "Teacher", "p-daniel", "Suggest a competition, request kit", "Suggest a competition to the admin, and ask for kit for an event.", "competitions", ["Suggest a competition", "Open an event", "Request kit for it"], 2),
  S("A1", "Programme admin", "p-omar", "Release a parent message", "Preview in English and Arabic, see every blocked family and why, release under your name, then read the delivery log.", "message-m3", ["Open Sara's draft", "Preview, then read who gets it and who does not", "Release under your name", "Simulate delivery and export the delivery log"], 3),
  S("A2", "Programme admin", "p-omar", "Approve a new template version", "Approve the new logistics wording and see it used.", "templates", ["Open the logistics template", "Read version 2 beside version 1", "Approve it", "Open the draft to see the new wording used"], 3),
  S("A3", "Programme admin", "p-omar", "Import students from a CSV", "Use the sample file, preview what changes, fix the mapping, apply.", "imports", ["Press Use the sample file", "Map the Class column to Year group", "Read the preview and the three rows with errors", "Apply, then read the Activity log entry"], 4),
  S("A4", "Programme admin", "p-omar", "Competitions and clashes", "Approve Daniel's suggestion, add an edition, set requirements, see the clashes.", "competitions", ["Approve Daniel's suggestion", "Open a competition and add an event", "Set skill requirements", "Enter a squad and read the clashes"], 2),
  S("A5", "Programme admin", "p-omar", "Equipment", "Issue kit for an event, return it as needing repair, see the reorder and service flags.", "equipment", ["Issue kit for Sara's request", "Return one item as needs repair", "Read the service and reorder flags"], 4),
  S("A6", "Programme admin", "p-omar", "Budget", "Add a line and see it waiting for the leader.", "budget", ["Add a budget line", "See it waiting for the leader"], 4),
  S("A7", "Programme admin", "p-omar", "School setup", "Users, settings and the Activity log with filters.", "school-setup", ["Read the settings and what each does", "Try a value below the floor of 20 for the smallest group", "Open the Activity log and filter by area"], 4),
  S("L1", "School leader", "p-mariam", "The six numbers", "Participation, skills coverage, spend, next 30 days, students to check on and year-on-year, each with its base.", "home", ["Read the six numbers", "See which is withheld, and why", "Open the year-on-year"], 1),
  S("L2", "School leader", "p-mariam", "Approve or reject spending", "Decide the two waiting budget lines, with a note.", "budget", ["Read the two waiting lines", "Approve the sensors", "Reject the hotel with a note"], 4),
  S("L3", "School leader", "p-mariam", "Emergency broadcast", "Reason, English and Arabic text, audience, preview, send.", "emergency", ["Give a reason", "Write it in English and Arabic", "Pick the audience and read the preview", "Review and send"], 3),
  S("L4", "School leader", "p-mariam", "Generate the reports", "Run every report and download it.", "reports", ["Open Reports", "View Cohort coverage and read what is withheld", "Download the PDF and CSV", "Find the files in Your files"], 4),
  S("L5", "School leader", "p-mariam", "Subject access export", "Everything held about one student, as a JSON file.", "student-st-hamda", ["Open Hamda's record", "Press Subject access export", "Read the time it took"], 4),
  S("P1", "Parent", "p-falasi", "Parent home", "Switch between Hamda and Saeed. Next event, what to bring, consent status and a calm progress story. Opens in Arabic.", "home", ["Read Hamda's next event and what to bring", "Read how Hamda is doing, then switch to Saeed", "Spot what needs a reply"], 1),
  S("P2", "Parent", "p-falasi", "Give travel consent", "Say yes to travel for the National Final. The teacher sees it.", "consents", ["Open Consents", "Respond to the travel request", "Give consent", "See it in the teacher's view"], 3),
  S("P3", "Parent", "p-falasi", "Withdraw media consent for Saeed", "From then on every leader view and every generated report shows Saeed under a stable alias.", "consents", ["Open Consents", "Withdraw photo and video consent for Saeed", "Read what changes", "Switch to the school leader and find Saeed under an alias"], 3),
  S("P4", "Parent", "p-falasi", "Messages inbox", "Open a message in Arabic and see it marked as read.", "inbox", ["Open the inbox", "Open a message", "Show the English original"], 3),
  S("P5", "Parent", "p-falasi", "Contact preferences", "Channel, language, and stopping celebration messages.", "preferences", ["Change the language or channel", "Set quiet hours", "Stop celebration messages", "Read why emergency messages cannot be stopped"], 3),
  S("P6", "Parent", "p-priya", "English, Arabic and back", "Switch language and see the whole portal turn right to left.", "family", ["Switch to Arabic", "Switch back"], 3),
  S("S1", "Student", "p-aarav", "My skills", "Skills in plain words, competitions Aarav is ready for, nearly there, and a self-assessment.", "home", ["Read my skills by domain", "See what I am ready for", "Suggest a skill with evidence", "Switch to Daniel, his coach, and find it in Approve skills tagged From student"], 1),
  S("S2", "Student", "p-leen", "Portal closed in Year 8", "Rule 12: the student login is closed below Year 9 and says why. The parent portal still works.", "home", ["Read why the portal is closed and who to ask", "Switch to Carmen Garcia, Leen's parent, to see the family portal still works"], 1),
];
export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id);
export const READY_NOW = new Set(SCENARIOS.map((s) => s.id));
export const PHASE_NAME: Record<number, string> = { 1: "", 2: "Teacher work build", 3: "Families and messages build", 4: "Admin and reports build" };
