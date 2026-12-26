import type { Task } from "@/lib/tasks";

export type PlanSlot = "intro" | "body-1" | "body-2" | "conclusion";

type Shape = {
  /** The paragraphs in the order they are written. */
  slots: readonly PlanSlot[];
  labels: Record<PlanSlot, string>;
  /** For the essay line. */
  short: Record<PlanSlot, string>;
  /** The slot of the last paragraph when it has no fixed place. */
  last: PlanSlot | null;
  intro: readonly ("paraphrase" | "position")[];
  body: readonly ("topicSentence" | "explanation" | "example" | "link")[];
  minutes: number;
  /** The fewest words the exam asks for. */
  words: number;
  /** Shown when the essay is still one long paragraph. */
  enter: string;
  /** The plan field which the third answer in Question can fill. */
  fromQuestion: "position" | "summary";
};

export const shapes: Record<Task, Shape> = {
  1: {
    slots: ["intro", "conclusion", "body-1", "body-2"],
    labels: { intro: "Introduction", conclusion: "Overview", "body-1": "Details 1", "body-2": "Details 2" },
    short: { intro: "Intro", conclusion: "Overview", "body-1": "Details 1", "body-2": "Details 2" },
    last: null,
    intro: ["paraphrase"],
    body: ["topicSentence", "explanation", "example"],
    minutes: 20,
    words: 150,
    enter: "Press Enter to start the overview.",
    fromQuestion: "summary",
  },
  2: {
    slots: ["intro", "body-1", "body-2", "conclusion"],
    labels: { intro: "Introduction", "body-1": "Body 1", "body-2": "Body 2", conclusion: "Conclusion" },
    short: { intro: "Intro", "body-1": "Body 1", "body-2": "Body 2", conclusion: "Conclusion" },
    last: "conclusion",
    intro: ["paraphrase", "position"],
    body: ["topicSentence", "explanation", "example", "link"],
    minutes: 40,
    words: 250,
    enter: "Press Enter to start Body 1.",
    fromQuestion: "position",
  },
};
