import type { QuestionType } from "@/types/content";
import { paragraphRoles, type ParagraphRole } from "@/types/draft";

export const roleQuestions: Record<QuestionType, string> = {
  opinion: "Which side is it on?",
  advantages: "Which side is it on?",
  development: "Which side is it on?",
  discussion: "Which view is it about?",
  "problem-solution": "What is this paragraph about: causes, problems or solutions?",
  "two-part": "Which question does it answer?",
};

export const roleDetails: Record<ParagraphRole, readonly [label: string, focus: string, placeholder: string]> = {
  agree: ["Agree", "reasons to agree", "One reason why I agree is that …"],
  disagree: ["Disagree", "reasons to disagree", "One reason why I disagree is that …"],
  "view-1": ["First view", "the first view", "Some people believe that …"],
  "view-2": ["Second view", "the second view", "Others argue that …"],
  "own-view": ["My own view", "my own view", "In my opinion, …"],
  advantages: ["Advantages", "the advantages", "One advantage of … is that …"],
  disadvantages: ["Disadvantages", "the disadvantages", "One disadvantage of … is that …"],
  positive: ["Positive", "the positive side", "One positive effect of … is that …"],
  negative: ["Negative", "the negative side", "One negative effect of … is that …"],
  causes: ["Causes", "the causes", "One cause of … is that …"],
  problems: ["Problems", "the problems", "One problem is that …"],
  solutions: ["Solutions", "the solutions", "One way to solve this is to …"],
  "answer-1": ["First question", "the first question", "One answer is that …"],
  "answer-2": ["Second question", "the second question", "One answer is that …"],
};

export function focusSentence(role: ParagraphRole | null, about: string): string {
  const subject = about.trim();
  const focus = role ? roleDetails[role][1] : "";
  const combined = [focus, subject].filter(Boolean).join(": ");
  if (!combined) return "Choose what this paragraph is about.";
  return "This paragraph is only about " + combined + (/[.!?]$/.test(combined) ? "" : ".");
}

/** Null when the question's type has no such role: the teacher may have changed the type. */
export function knownRole(role: ParagraphRole | null, type: QuestionType) {
  return role && paragraphRoles[type].includes(role) ? role : null;
}
