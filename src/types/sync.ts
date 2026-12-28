import { z } from "zod";
import { draftSchema } from "@/lib/storage/schema";
import { oldReviewSchema, reviewSchema } from "./review";

const key = z.string().min(1);
const revision = z.int().nonnegative();
const draft = z.strictObject({ kind: z.literal("draft"), key, value: draftSchema });
// The old form too: the browser parses the whole answer, and one old record must not stop all the others.
const review = z.strictObject({ kind: z.literal("review"), key, value: z.union([reviewSchema, oldReviewSchema]) });
const phrases = z.strictObject({ kind: z.literal("phrases"), key, value: z.array(z.string()) });
const matches = (entry: z.infer<typeof draft | typeof review | typeof phrases>) =>
  entry.kind === "phrases" || entry.key === entry.value.questionId;

const base = { base: revision };
const version = { version: revision.min(1) };
export const syncChangeSchema = z.discriminatedUnion("kind", [
  draft.extend(base), review.extend(base), phrases.extend(base),
]).refine(matches);
export const syncItemSchema = z.discriminatedUnion("kind", [
  draft.extend(version), review.extend(version), phrases.extend(version),
]).refine(matches);
// "database" is the id of the database the known versions come from: a restored one has another id.
// Optional: a tab opened before this field appeared does not send it and would refuse it in the answer.
export const syncRequestSchema = z.strictObject({
  student: key, database: z.string().optional(), known: z.record(z.string(), revision), changes: z.array(syncChangeSchema),
});
export const syncResponseSchema = z.strictObject({ database: z.string().optional(), items: z.array(syncItemSchema) });
export type SyncChange = z.infer<typeof syncChangeSchema>;
export type SyncItem = z.infer<typeof syncItemSchema>;
export type SyncRequest = z.infer<typeof syncRequestSchema>;
export type SyncResponse = z.infer<typeof syncResponseSchema>;
