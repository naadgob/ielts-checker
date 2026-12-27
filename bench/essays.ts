import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { overallBand } from "@/server/review/build";
import type { PictureType } from "@/server/pictures";
import { criterionIds, type CriterionId } from "@/types/review";
import type { Task } from "./prompts";

/** What a model may see. */
export type Input = {
  id: string; task: Task; question: string; essay: string; data?: string; picture?: { type: PictureType; data: string };
};
/** What the people gave. Kept apart, so a request cannot get it. */
export type Human = { band: number; criteria?: Record<CriterionId, number> };
export type Essay = { input: Input; human: Human };

/** A mistake of the user: the message is all they need. */
export class BenchError extends Error {}

const filled = z.string().refine(text => text.trim() !== "", "is empty");
const whole = z.int().min(1).max(9);
const fileSchema = z.strictObject({
  task: z.union([z.literal(1), z.literal(2)]),
  question: filled,
  essay: filled,
  picture: z.string().min(1).optional(),
  data: filled.optional(),
  band: z.number().min(1).max(9).multipleOf(0.5).optional(),
  criteria: z.strictObject({ task: whole, coherence: whole, vocabulary: whole, grammar: whole }).optional(),
  source: z.string().optional(),
});

/** By the first bytes, as src/server/pictures.ts does: that file needs "server-only" and cannot run here. */
function pictureType(bytes: Buffer): PictureType | null {
  const starts = (head: string, at = 0) => bytes.subarray(at, at + head.length).toString("latin1") === head;
  if (starts("\x89PNG\r\n\x1a\n")) return "image/png";
  if (starts("\xff\xd8\xff")) return "image/jpeg";
  return starts("RIFF") && starts("WEBP", 8) ? "image/webp" : null;
}

async function loadFolder(folder: string, shown: string): Promise<Essay[]> {
  const files = await readdir(folder).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [] as string[];
    throw error;
  });
  const essays: Essay[] = [];
  for (const name of files.filter(name => name.endsWith(".json")).sort()) {
    const fail = (what: string): never => {
      throw new BenchError(`${shown}${name}: ${what}`);
    };
    let json: unknown;
    try {
      json = JSON.parse((await readFile(join(folder, name), "utf8")).replace(/^\uFEFF/, ""));
    } catch {
      fail("this is not JSON.");
    }
    const parsed = fileSchema.safeParse(json);
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      fail(`${issue.path.join(".") || "file"}: ${issue.message}`);
    }
    const { task, question, essay, data, picture, band, criteria } = parsed.data!;
    if (band === undefined && !criteria) fail("band: needs band, criteria or both.");
    if (task === 1 && data === undefined && !picture) fail("picture: Task 1 needs picture, data or both.");
    const input: Input = { id: name.slice(0, -".json".length), task, question, essay };
    if (task === 1) {
      if (data !== undefined) input.data = data;
      if (picture) {
        const bytes = await readFile(join(folder, picture)).catch(() => fail(`picture: cannot read ${picture}.`));
        const type = pictureType(bytes) ?? fail("picture: not a png, jpeg or webp file.");
        input.picture = { type, data: bytes.toString("base64") };
      }
    }
    const overall = band ?? overallBand(Object.fromEntries(
      criterionIds.map(id => [id, { band: criteria![id] }])) as Record<CriterionId, { band: number }>);
    essays.push({ input, human: { band: overall, ...(criteria && { criteria }) } });
  }
  return essays;
}

const bare = (text: string) => text.replace(/\s+/g, "").toLowerCase();

/** All files are read and checked before the first request: a mistake must not cost money. */
export async function loadEssays(folder: string): Promise<{ essays: Essay[]; anchors: Essay[] }> {
  const essays = await loadFolder(folder, "graded/");
  const anchors = await loadFolder(join(folder, "anchors"), "graded/anchors/");
  if (!essays.length) throw new BenchError("No .json files in graded/.");
  for (const anchor of anchors) {
    const same = essays.find(essay => bare(essay.input.essay) === bare(anchor.input.essay));
    if (same) {
      throw new BenchError(`graded/anchors/${anchor.input.id}.json: essay: the same text as ${same.input.id}.json, `
        + "the model would get the answer.");
    }
  }
  return { essays, anchors };
}
