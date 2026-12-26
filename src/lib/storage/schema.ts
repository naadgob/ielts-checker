import { z } from "zod";
import { paragraphRoles, type Draft } from "@/types/draft";
const string = z.string();
const paragraph = z.strictObject({
  about: string,
  role: z.enum(Object.values(paragraphRoles).flat()).nullable(),
  ideas: string, topicSentence: string, explanation: string, example: string, link: string,
});
export const draftSchema: z.ZodType<Draft> = z.strictObject({
  questionId: string.min(1),
  analysis: z.strictObject({subject: string, keyIssue: string, position: string}),
  ideaNotes: z.record(string, string),
  plan: z.strictObject({
    introduction: z.strictObject({paraphrase: string, position: string}),
    body: z.tuple([paragraph, paragraph]),
    conclusion: z.strictObject({summary: string, answer: string}),
  }),
  essay: string,
  timer: z.strictObject({remainingMs: z.number().nonnegative(), startedAt: z.number().nonnegative().nullable()}),
  updatedAt: z.iso.datetime({offset:true}),
});
