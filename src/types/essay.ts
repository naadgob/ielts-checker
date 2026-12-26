/** Результат анализа текста без ИИ (src/lib/essay). */

export type SentenceStructure = "simple" | "compound" | "complex" | "relative" | "passive" | "inversion";

/** Позиции в исходном тексте: text.slice(start, end). */
export interface TextRange {
  start: number;
  end: number;
}

export interface TextIssue extends TextRange {
  /** Постоянное имя правила, например "subject-verb". */
  rule: string;
  /** Объяснение для ученика: простой английский, одно-два предложения. */
  message: string;
}

export interface RepeatedWord {
  word: string;
  count: number;
  /** Слово из вопроса: повторять его нормально. */
  fromQuestion: boolean;
}

export interface EssayAnalysis {
  wordCount: number;
  paragraphCount: number;
  structures: Record<SentenceStructure, TextRange[]>;
  issues: TextIssue[];
  /** Фразы темы, найденные в эссе (с учётом форм слов). */
  usedPhrases: string[];
  repeatedWords: RepeatedWord[];
}

export interface AnalyzeEssayInput {
  essay: string;
  question: string;
  phrases: readonly string[];
}
