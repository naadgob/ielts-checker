import { z } from "zod";
import type { SentenceStructure } from "./essay";

/** Контент Task 2. Схемы проверяют файлы из content/, типы выводятся из них. */

const text = z.string().trim().min(1);
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export const questionTypes = [
  "opinion", // To what extent do you agree or disagree? / Is this fair?
  "discussion", // Discuss both views and give your own opinion
  "advantages", // Do the advantages outweigh the disadvantages?
  "development", // Is this a positive or negative development?
  "problem-solution", // Causes or problems, and solutions
  "two-part", // Why is this? + Is it positive or negative?
] as const;
export const questionTypeSchema = z.enum(questionTypes);

export const questionSchema = z.strictObject({
  /** Постоянный: к нему привязан черновик ученика. Не менять при правке текста. */
  id,
  type: questionTypeSchema,
  prompt: text,
  /** Пример анализа. Ученик видит его, только когда сам откроет. */
  example: z.strictObject({ subject: text, keyIssue: text, position: text }).optional(),
});

export const collocationSchema = z.strictObject({ phrase: text, meaning: text });

export const phraseGroupSchema = z.strictObject({
  meaning: text,
  phrases: z
    .array(
      z.strictObject({
        phrase: text,
        example: text,
        fromArticle: z.boolean().optional(),
        note: text.optional(),
      }),
    )
    .min(1),
});

export const articleSchema = z.strictObject({
  id,
  title: text,
  source: z.strictObject({ name: text, url: z.url({ protocol: /^https?$/ }) }),
  /** Слова в {скобках} выделены в тексте и есть в glossary. */
  sections: z.array(z.strictObject({ heading: text, text })).min(1),
  glossary: z.array(z.strictObject({ term: text, partOfSpeech: text, meaning: text, example: text })),
  ideas: z.array(z.strictObject({ title: text, explanation: text, inEssay: text })),
  phraseGroups: z.array(phraseGroupSchema),
});

/** The label may be empty while the side has no points. */
const ideaSideSchema = z.strictObject({ label: z.string().trim(), points: z.array(text) });

export const topicSchema = z.strictObject({
  id,
  category: text,
  name: text,
  title: text,
  source: z.string().trim(),
  text,
  collocations: z.array(collocationSchema),
  phraseGroups: z.array(phraseGroupSchema),
  ideas: z.strictObject({ first: ideaSideSchema, second: ideaSideSchema }),
  questions: z.array(questionSchema).min(1),
  modelParagraph: z.strictObject({ topicSentence: text, explanation: text, example: text, link: text }).optional(),
  articleIds: z.array(id),
});

export type QuestionType = z.infer<typeof questionTypeSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Collocation = z.infer<typeof collocationSchema>;
export type PhraseGroup = z.infer<typeof phraseGroupSchema>;
export type Article = z.infer<typeof articleSchema>;
export type Topic = z.infer<typeof topicSchema>;

export const ideaPromptGroupSchema = z.strictObject({
  id: z.enum(["personal", "perspectives"]),
  title: text,
  intro: text,
  prompts: z.array(z.strictObject({ id: text, label: text, example: text })),
});
export type IdeaPromptGroup = z.infer<typeof ideaPromptGroupSchema>;

const structureIds = ["simple", "compound", "complex", "relative", "passive", "inversion"] as const satisfies readonly SentenceStructure[];
export const structureSchema = z.strictObject({
  id: z.enum(structureIds),
  name: text,
  description: text,
  example: text,
});
export type StructureInfo = z.infer<typeof structureSchema>;
