import { createHash } from "node:crypto";
import { z } from "zod";
import { getParagraphs } from "@/lib/essay/outline";
import { countWords } from "@/lib/essay/words";
import { reviewTask1Input, reviewTask1Prompt } from "@/server/prompts/review-task1";
import { reviewTask2Input, reviewTask2Prompt } from "@/server/prompts/review-task2";
import { buildReview, overallBand } from "@/server/review/build";
import { criterionIds, rawReviewSchema, type CriterionId } from "@/types/review";
import { BenchError, type Essay, type Input } from "./essays";
import { models, type ModelKey } from "./models";
import { anchorsPrompt, criterionPrompt, fullPrompt } from "./prompts";

export const variants = ["site", "strict", "balanced", "split", "calibrated"] as const;
export type Variant = (typeof variants)[number];

const noNumbers = "The numbers were not typed in. Read them from the attached picture.";

function userText({ task, question, essay, data }: Input, missing = noNumbers) {
  const paragraphs = getParagraphs(essay).map(({ start, end }) => essay.slice(start, end));
  const words = countWords(essay);
  return task === 2 ? reviewTask2Input(question, paragraphs, words)
    : reviewTask1Input(question, data ?? missing, paragraphs, words);
}

function userContent(input: Input) {
  const text = userText(input);
  // The picture stands before the words that are about it.
  return input.picture ? [
    { type: "image_url", image_url: { url: `data:${input.picture.type};base64,${input.picture.data}` } },
    { type: "text", text },
  ] : text;
}

function example({ input, human }: Essay) {
  const bands = criterionIds.filter(() => human.criteria).map(id => `${id} ${human.criteria![id]}`);
  return `<example>\n${userText(input, "(The picture of this example is not attached.)")}\n`
    + `Bands from examiners: ${[...bands, `overall ${human.band}`].join(", ")}\n</example>`;
}

const feedback = rawReviewSchema.shape.criteria.shape.task.shape;
const judged = { evidence: z.string(), limit: z.string(), band: feedback.band };
const oneSchema = z.strictObject(judged);
const reasonedCriterion = z.strictObject({ ...judged, good: feedback.good, improve: feedback.improve });
const reasonedSchema = z.strictObject({
  ...rawReviewSchema.shape,
  criteria: z.strictObject({
    task: reasonedCriterion, coherence: reasonedCriterion, vocabulary: reasonedCriterion, grammar: reasonedCriterion,
  }),
});

const notEverywhere = ["$schema", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "minLength",
  "maxLength", "pattern", "format", "minItems", "maxItems", "multipleOf"];

/** Without the limits that not every provider takes. zod still checks the answer. */
export function requestSchema(schema: z.ZodType): Record<string, unknown> {
  const clean = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(clean);
    if (typeof node !== "object" || !node) return node;
    const out: Record<string, unknown> = Object.fromEntries(Object.entries(node)
      .filter(([key]) => !notEverywhere.includes(key))
      // Names of fields are not keywords: keep all of them, in their order.
      .map(([key, value]) => [key, key === "properties"
        ? Object.fromEntries(Object.entries(value as object).map(([name, field]) => [name, clean(field)])) : clean(value)]));
    if (out.properties) {
      out.required = Object.keys(out.properties as object);
      out.additionalProperties = false;
    }
    return out;
  };
  return clean(z.toJSONSchema(schema)) as Record<string, unknown>;
}

/** The requests that make one check: one, or one per criterion. */
function steps(task: Input["task"], variant: Variant) {
  if (variant === "split") {
    return criterionIds.map(criterion => ({
      criterion, name: "criterion", schema: oneSchema as z.ZodType, prompt: criterionPrompt(task, criterion, "balanced"),
    }));
  }
  return [{
    criterion: undefined as CriterionId | undefined, name: "review",
    schema: (variant === "site" ? rawReviewSchema : reasonedSchema) as z.ZodType,
    prompt: variant === "site" ? (task === 1 ? reviewTask1Prompt : reviewTask2Prompt) : fullPrompt(task, variant),
  }];
}

export type Job = {
  key: string; essay: Input; variant: Variant; criterion?: CriterionId; model: ModelKey; effort: string;
  anchors: boolean; repeat: number; body: string;
};
export const requestName = ({ essay, variant, criterion }: Job) =>
  [essay.id, variant, ...(criterion ? [criterion] : [])].join("_");

export type Plan = {
  models: ModelKey[]; variants: Variant[]; efforts: string[]; anchors: boolean; repeat: number;
};

function requestBody(model: ModelKey, effort: string, system: string, content: unknown, name: string, schema: z.ZodType) {
  const { id, only } = models[model];
  // The gateway turns "medium" into "high" for Gemini, so its level goes to Google itself.
  const google = model === "gemini";
  return JSON.stringify({
    model: id,
    messages: [{ role: "system", content: system }, { role: "user", content }],
    max_tokens: 16000,
    stream: false,
    response_format: { type: "json_schema", json_schema: { name, strict: true, schema: requestSchema(schema) } },
    ...(!google && { reasoning: { effort } }),
    providerOptions: { gateway: { only: [only] }, ...(google && { google: { thinkingConfig: { thinkingLevel: effort } } }) },
  });
}

/** Every request of the run. The human bands of the essays are not passed on: only "input" is taken. */
export function plan(essays: readonly Essay[], anchors: readonly Essay[], options: Plan): Job[] {
  const jobs: Job[] = [];
  for (const { input } of essays) {
    const examples = options.anchors ? anchors.filter(anchor => anchor.input.task === input.task) : [];
    if (options.anchors && !examples.length) {
      throw new BenchError(`--anchors: no examples for Task ${input.task} in graded/anchors/.`);
    }
    const marked = examples.length ? "\n\n" + anchorsPrompt(examples.map(example)) : "";
    const content = userContent(input);
    for (const variant of options.variants) {
      for (const { criterion, name, schema, prompt } of steps(input.task, variant)) {
        for (const model of options.models) {
          for (const effort of options.efforts) {
            const body = requestBody(model, effort, prompt + marked, content, name, schema);
            const hash = createHash("sha256").update(body).digest("hex").slice(0, 16);
            for (let repeat = 1; repeat <= options.repeat; repeat++) {
              const key = [input.id, model, variant, criterion ?? "all", effort,
                options.anchors ? "anchors" : "plain", repeat, hash].join("|");
              jobs.push({ key, essay: input, variant, criterion, model, effort, anchors: options.anchors, repeat, body });
            }
          }
        }
      }
    }
  }
  return jobs;
}

/** How many of the model's quotes are not in the text. Whole words only, as buildReview wants them. */
function countQuotes(essay: string, answer: unknown) {
  const paragraphs = getParagraphs(essay).map(({ start, end }) => essay.slice(start, end));
  const found = (paragraph: number, text: string) => {
    const where = paragraphs[paragraph - 1] ?? "";
    for (let at = where.indexOf(text); at !== -1; at = where.indexOf(text, at + 1)) {
      const cutBefore = /^[\p{L}\p{N}]/u.test(text) && /[\p{L}\p{N}]$/u.test(where.slice(0, at));
      const cutAfter = /[\p{L}\p{N}]$/u.test(text) && /^[\p{L}\p{N}]/u.test(where.slice(at + text.length));
      if (!cutBefore && !cutAfter) return true;
    }
    return false;
  };
  let quotes = 0;
  let lost = 0;
  const walk = (node: unknown) => {
    if (typeof node !== "object" || !node) return;
    const { paragraph, text } = node as { paragraph?: unknown; text?: unknown };
    if (typeof paragraph === "number" && typeof text === "string") {
      quotes++;
      if (!found(paragraph, text)) lost++;
    } else Object.values(node).forEach(walk);
  };
  walk(answer);
  return { quotes, lost };
}

export type Judged = {
  error?: string; bands?: Partial<Record<CriterionId, number>>; band?: number; quotes: number; lost: number; answer?: unknown;
};

/** What one response of the gateway is worth. A bad one is a refusal of the model, not a zero. */
export function judge(job: Job, json: any): Judged {
  const none = { quotes: 0, lost: 0 };
  const choice = json?.choices?.[0];
  if (choice?.finish_reason && choice.finish_reason !== "stop") return { ...none, error: "finish_reason: " + choice.finish_reason };
  const content = choice?.message?.content;
  if (typeof content !== "string" || !content) return { ...none, error: "no text in the answer" };
  let answer: any;
  try {
    answer = JSON.parse(content);
  } catch {
    return { ...none, error: "answer is not JSON", answer: content };
  }
  const kept = { ...countQuotes(job.essay.essay, answer), answer };
  const bad = { ...kept, error: "bad answer" };
  if (job.criterion) {
    const parsed = oneSchema.safeParse(answer);
    return parsed.success ? { ...kept, bands: { [job.criterion]: parsed.data.band } } : bad;
  }
  let raw = answer;
  if (job.variant !== "site") {
    raw = structuredClone(answer);
    for (const criterion of Object.values(raw?.criteria ?? {})) {
      if (typeof criterion !== "object" || !criterion) continue;
      delete (criterion as Record<string, unknown>).evidence;
      delete (criterion as Record<string, unknown>).limit;
    }
  }
  const result = buildReview({
    questionId: job.essay.id, question: job.essay.question, essay: job.essay.essay,
    source: "ai", createdAt: new Date().toISOString(), answer: raw,
  });
  if (!result.ok) return bad;
  const { criteria } = result.review;
  return { ...kept, bands: Object.fromEntries(criterionIds.map(id => [id, criteria[id].band])), band: overallBand(criteria) };
}
