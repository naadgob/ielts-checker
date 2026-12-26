import { z } from "zod";
import { draftSchema } from "@/lib/storage/schema";
import { reviewSchema } from "./review";

const key = z.string().min(1);
const revision = z.int().nonnegative();
const draft = z.strictObject({ kind: z.literal("draft"), key, value: draftSchema });
const review = z.strictObject({ kind: z.literal("review"), key, value: reviewSchema });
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
export const syncRequestSchema = z.strictObject({
  student: key, known: z.record(z.string(), revision), changes: z.array(syncChangeSchema),
});
export const syncResponseSchema = z.strictObject({ items: z.array(syncItemSchema) });
export type SyncChange = z.infer<typeof syncChangeSchema>;
export type SyncItem = z.infer<typeof syncItemSchema>;
export type SyncRequest = z.infer<typeof syncRequestSchema>;
export type SyncResponse = z.infer<typeof syncResponseSchema>;
