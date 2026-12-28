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
  /** Task 1 only: the section under whose title the group stands. */
  part: z.enum(["start", "details"]).optional(),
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

/** A whole sample essay from the teacher. It names its topic itself, so edits of the topic cannot lose it. */
export const sampleEssaySchema = z.strictObject({
  id,
  topicId: id,
  title: text,
  /** The teacher's own words for the kind of question. */
  type: text,
  text,
  collocations: z.array(collocationSchema),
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
export type SampleEssay = z.infer<typeof sampleEssaySchema>;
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

/** Task 1 (Academic): content/task1/. */
export const task1Kinds = ["line", "bar", "pie", "table", "mixed", "process", "map"] as const;
const kind = z.enum(task1Kinds);
const task1Id = z.string().max(80).regex(/^task1(-[a-z0-9]+)+$/);

const series = z.strictObject({ name: text, values: z.array(z.number().nonnegative()).min(1) });
const xy = { title: text, yTitle: text, x: z.array(text).min(2), series: z.array(series).min(1).max(3) };
const place = z.number().nonnegative();
const mapItem = z.strictObject({
  label: text, shape: z.enum(["water", "open", "trees", "road", "building"]),
  x: place, y: place, w: place.positive(), h: place.positive(),
});

export const visualSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("line"), ...xy }),
  z.strictObject({ type: z.literal("bar"), ...xy }),
  z.strictObject({
    type: z.literal("pies"), title: text,
    charts: z.array(z.strictObject({ title: text, parts: z.array(z.strictObject({ name: text, value: z.number().positive() })).min(2) })).min(1),
  }),
  z.strictObject({
    type: z.literal("table"), title: text, first: text, columns: z.array(text).min(1),
    rows: z.array(z.strictObject({ name: text, values: z.array(z.number()).min(1) })).min(1),
  }),
  z.strictObject({
    type: z.literal("process"), title: text, cycle: z.boolean(),
    stages: z.array(z.strictObject({ title: text, text })).min(2),
  }),
  z.strictObject({
    type: z.literal("maps"), title: text, width: place.positive(), height: place.positive(),
    maps: z.array(z.strictObject({ title: text, items: z.array(mapItem).min(1) })).min(2),
  }),
  // The teacher's own picture. Its size is kept so that the page does not jump while it loads.
  z.strictObject({
    type: z.literal("picture"), title: z.string().trim(), picture: z.uuid(),
    width: z.int().min(1).max(4000), height: z.int().min(1).max(4000), numbers: text.optional(),
  }),
]);

export const task1Schema = z.strictObject({
  id: task1Id,
  kind,
  name: text,
  prompt: text,
  visuals: z.array(visualSchema).min(1),
  example: z.strictObject({ subject: text, keyIssue: text, position: text }).optional(),
});

export const task1PhraseSchema = z.strictObject({
  kinds: z.array(kind).min(1), part: z.enum(["start", "details"]).optional(), meaning: text,
  phrases: z.array(z.strictObject({ phrase: text, example: text })).min(1),
});

export const detailPromptsSchema = z.strictObject({
  kinds: z.array(kind).min(1),
  prompts: z.array(z.strictObject({ id: z.string().regex(/^t1-[a-z]+$/), label: text, example: text })).min(1),
});

export type Task1Kind = z.infer<typeof kind>;
export type Visual = z.infer<typeof visualSchema>;
export type Task1 = z.infer<typeof task1Schema>;
