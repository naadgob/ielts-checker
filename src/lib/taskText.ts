import type { Task } from "@/lib/tasks";
import type { QuestionType, Task1, Task1Kind } from "@/types/content";

/** The words of the screens where Task 1 and Task 2 differ. No kind means Task 2. */

export const rubric = " Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.";

/** The whole task as it is printed in the exam. */
export function taskPrompt({ prompt }: Pick<Task1, "prompt">) {
  return prompt + rubric;
}

/** A task split into what it asks about and the standing instructions of Task 1. A Task 2 question has none. */
export function promptParts(prompt: string) {
  return prompt.endsWith(rubric) ? [prompt.slice(0, -rubric.length), rubric.trim()] as const : [prompt, ""] as const;
}

export const kindNames: Record<Task1Kind, string> = {
  line: "Line graph", bar: "Bar chart", pie: "Pie charts", table: "Table", mixed: "Two charts", process: "Process", map: "Maps",
};

/** The word on the fold with the drawing. */
export const drawingNames: Record<Task1Kind, string> = {
  line: "Chart", bar: "Chart", pie: "Chart", table: "Table", mixed: "Charts", process: "Diagram", map: "Maps",
};

const numbers = "Practice data. The numbers are made up.";
export const drawingNotes: Record<Task1Kind, string> = {
  line: numbers, bar: numbers, pie: numbers, table: numbers, mixed: numbers,
  process: "Practice material.", map: "Practice material, not a real place.",
};

const introStarts: Record<Task1Kind, string> = {
  line: "The line graph gives", bar: "The bar chart gives", pie: "The pie charts give", table: "The table gives",
  mixed: "The charts give", process: "The diagram gives", map: "The maps give",
};

export function questionText(kind?: Task1Kind) {
  if (!kind) return {
    title: "Analyse the question",
    intro: "Before you write, be sure what the question is really asking. Most off-topic essays go wrong here.",
    fields: [
      { id: "subject", label: "General topic", hint: "What is the question about, in two or three words?",
        placeholder: "For example: clothing", rows: 1, exampleLabel: "Example" },
      { id: "keyIssue", label: "Key issue", hint: "What exactly about this topic? What is it not asking?",
        placeholder: "The question is about …, not about …", rows: 2, exampleLabel: "Example" },
      { id: "position", label: "Your position", hint: "Your clear answer to the question, in one sentence",
        placeholder: "I believe that …", rows: 2, exampleLabel: "One possible position" },
    ] as const,
  };
  const undated = kind === "process" || kind === "map";
  return {
    title: "Read the task",
    intro: "Look carefully before you write. Find what is shown and what matters most.",
    fields: [
      { id: "subject", label: "What does it show?", hint: "Say it in your own words. This helps with the introduction.",
        placeholder: "It shows …", rows: 2, exampleLabel: "Example" },
      { id: "keyIssue", label: "Units and time",
        hint: undated ? "Is there a date? Choose the tense." : "What do the numbers mean? Which years? Choose the tense.",
        placeholder: "The tense is …", rows: 2, exampleLabel: "Example" },
      { id: "position", label: "Main features", hint: "What do you see first, without exact numbers? This is your overview.",
        placeholder: "Overall, …", rows: 2, exampleLabel: "Example" },
    ] as const,
  };
}

export function ideasText(kind?: Task1Kind) {
  return kind ? {
    title: "Choose details",
    intro: "Find the details worth writing about. Answer in short notes, then send your best notes to a paragraph.",
    one: "note", many: "notes", item: "details",
    example: "Example", empty: "Write a note first.",
  } : {
    title: "Generate ideas",
    intro: "No ideas yet? Do not wait for a perfect one. Answer these small questions in short notes, then send your best ideas to a paragraph.",
    one: "idea", many: "ideas", item: "ideas",
    example: "Example: free education", empty: "Write an idea first.",
  };
}

export type PlanField = {
  key: "paraphrase" | "position" | "summary" | "answer";
  label: string;
  placeholder: string;
  hint?: string;
  /** May be filled from the third field of Question. */
  fromQuestion?: boolean;
};

export function planCopy(kind?: Task1Kind, type?: QuestionType) {
  if (!kind) return {
    intro: "Each body paragraph has one job." + (type && ["opinion", "advantages", "development"].includes(type)
      ? " If it is about the positive side, everything in it stays on the positive side." : ""),
    fields: {
      intro: [
        { key: "paraphrase", label: "Say the question in your own words", placeholder: "These days, …" },
        { key: "position", label: "Give your position", placeholder: "In my view, …", fromQuestion: true },
      ],
      conclusion: [
        { key: "summary", label: "Your main ideas", hint: "Repeat them briefly in different words. Add nothing new.", placeholder: "In conclusion, …" },
        { key: "answer", label: "Your answer to the question", hint: "It must match your position in the introduction.", placeholder: "Overall, …" },
      ],
    } satisfies Record<string, PlanField[]>,
    body: {
      about: "What is this paragraph about?", aboutExample: "For example: wearing Western style",
      ideas: "Ideas for this paragraph", ideasHint: "Choose one or two. Delete any idea that belongs to the other paragraph.",
      ideasExample: "Your notes from the Ideas step appear here", more: "Get ideas",
      steps: [
        ["topicSentence", "Topic sentence", "One important point is that …"],
        ["explanation", "Explain", "This is because …"],
        ["example", "Example", "For example, …"],
        ["link", "Link back", "Therefore, …"],
      ] as const,
    },
  };
  return {
    intro: "Write an introduction and an overview, then two paragraphs with numbers and details.",
    fields: {
      intro: [{ key: "paraphrase", label: "Say the task in your own words", placeholder: introStarts[kind] + " information about …" }],
      conclusion: [
        { key: "summary", label: "First main feature", hint: "No exact numbers here.", placeholder: "Overall, …", fromQuestion: true },
        { key: "answer", label: "Second main feature", placeholder: "It is also clear that …" },
      ],
    } satisfies Record<string, PlanField[]>,
    body: {
      about: "What do you group here?", aboutExample: "For example: the two things that went up",
      ideas: "Numbers for this paragraph", ideasHint: "Choose the most useful. Delete any note that belongs to the other paragraph.",
      ideasExample: "Your notes from the Details step appear here", more: "Get details",
      steps: [
        ["topicSentence", "Main point", "The main change was in …"],
        ["explanation", "Exact numbers", "It rose from … to …"],
        ["example", "Comparison", "In contrast, …"],
      ] as const,
    },
  };
}

/** The names of the three answers of Question, in the teacher's page and the report. */
export const analysisNames: Record<Task, { subject: string; keyIssue: string; position: string }> = {
  1: { subject: "What it shows", keyIssue: "Units and time", position: "Main features" },
  2: { subject: "General topic", keyIssue: "Key issue", position: "Position" },
};

/** The names of the plan fields. */
export const planNames = {
  1: { paraphrase: "Paraphrase", position: "Position", summary: "First main feature", answer: "Second main feature",
    about: "Group", ideas: "Numbers", topicSentence: "Main point", explanation: "Exact numbers", example: "Comparison", link: "Link back" },
  2: { paraphrase: "Paraphrase", position: "Position", summary: "Summary", answer: "Answer",
    about: "About", ideas: "Ideas", topicSentence: "Topic sentence", explanation: "Explain", example: "Example", link: "Link back" },
};

/** The same names in the help panel of Write, where they speak to the student. */
export const helpNames: typeof planNames = {
  1: planNames[1],
  2: { ...planNames[2], position: "Your position", answer: "Your answer", ideas: "Your ideas" },
};
