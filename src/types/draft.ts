import type { QuestionType } from "./content";

/** Работа ученика над одним вопросом. Хранится в браузере до этапа 3. */

/** О чём абзац. Набор зависит от типа вопроса, см. paragraphRoles. */
export type ParagraphRole =
  | "agree" | "disagree"
  | "view-1" | "view-2" | "own-view"
  | "advantages" | "disadvantages"
  | "positive" | "negative"
  | "causes" | "problems" | "solutions"
  | "answer-1" | "answer-2";

export const paragraphRoles: Record<QuestionType, readonly ParagraphRole[]> = {
  opinion: ["agree", "disagree"],
  discussion: ["view-1", "view-2", "own-view"],
  advantages: ["advantages", "disadvantages"],
  development: ["positive", "negative"],
  "problem-solution": ["causes", "problems", "solutions"],
  "two-part": ["answer-1", "answer-2"],
};

export interface BodyParagraphPlan {
  about: string;
  role: ParagraphRole | null;
  ideas: string;
  topicSentence: string;
  explanation: string;
  example: string;
  link: string;
}

export interface Draft {
  questionId: string;
  analysis: { subject: string; keyIssue: string; position: string };
  /** Ответы на вопросы шага Ideas: ключ вопроса → заметка. */
  ideaNotes: Record<string, string>;
  plan: {
    introduction: { paraphrase: string; position: string };
    body: [BodyParagraphPlan, BodyParagraphPlan];
    conclusion: { summary: string; answer: string };
  };
  essay: string;
  timer: TimerState;
  /** ISO 8601 */
  updatedAt: string;
}

export interface TimerState {
  /** Осталось на момент последней паузы или запуска. */
  remainingMs: number;
  /** Когда запущен (epoch ms). null – на паузе. */
  startedAt: number | null;
}
