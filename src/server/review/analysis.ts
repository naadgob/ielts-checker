// The second request: the analysis. To change the model, change this file only.
import { z } from "zod";
import { rawAnalysisSchema, type Bands } from "@/types/review";
import { analysisTask1Prompt } from "../prompts/analysis-task1";
import { analysisTask2Prompt } from "../prompts/analysis-task2";
import { essayInput, type Usage } from "./ai";
import type { ReviewInput } from "./index";
import { logFailure } from "./log";

export type AnalysisInput = ReviewInput & { bands: Bands };
/** The model was still writing when we stopped waiting: it may be paid for, but we do not know the tokens. */
export class TimedOut extends Error {}

/** Null is an unusable answer. Throws when there was no answer. "spent" is called for a paid one. */
export type AnalysisSource = (input: AnalysisInput, spent: (usage: Usage) => void) => Promise<unknown>;

/** The shape of docs/ai-review/analysis.schema.json: strict mode takes no limits and no "type" lists. */
export const analysisFormat: unknown = JSON.parse(JSON.stringify(z.toJSONSchema(rawAnalysisSchema)), (_, value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const { $schema, minimum, maximum, ...node } = value as Record<string, unknown>;
  if (!Array.isArray(node.type)) return node;
  const { type, ...rest } = node;
  return { ...rest, anyOf: (type as unknown[]).map(type => ({ type })) };
});

export const bandsLine = ({ task, coherence, vocabulary, grammar }: Bands) =>
  `<bands task="${task}" coherence="${coherence}" vocabulary="${vocabulary}" grammar="${grammar}" />`;

const responseSchema = z.object({
  status: z.string().nullish(),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }).nullish(),
  output: z.array(z.object({
    type: z.string(),
    content: z.array(z.object({ type: z.string(), text: z.string().optional() })).nullish(),
  })).nullish(),
});

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function analysisSource(apiKey: string): AnalysisSource {
  return async (input, spent) => {
    const controller = new AbortController();
    // Ends before the route's 300 seconds. No second try: the student has a button for that.
    const timeout = setTimeout(() => controller.abort(), 270_000);
    let response, body;
    try {
      response = await fetch((process.env.OPENAI_BASE_URL || "https://api.openai.com") + "/v1/responses", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
        signal: controller.signal,
        body: JSON.stringify({
          model: "gpt-6.1-terra",
          input: [
            { role: "developer", content: input.data === undefined ? analysisTask2Prompt : analysisTask1Prompt },
            { role: "user", content: [
              ...(input.pictures ?? []).map(picture => ({ type: "input_image",
                image_url: `data:${picture.type};base64,${picture.data}` })),
              { type: "input_text", text: essayInput(input) + "\n" + bandsLine(input.bands) },
            ] },
          ],
          reasoning: { effort: "xhigh" },
          text: { format: { type: "json_schema", name: "analysis", strict: true, schema: analysisFormat } },
          max_output_tokens: 32000,
          store: false,
        }),
      });
      body = await response.text();
    } catch (error) {
      logFailure("no answer", response?.status, response?.headers.get("x-request-id"));
      throw controller.signal.aborted ? new TimedOut() : error;
    } finally {
      clearTimeout(timeout);
    }
    const requestId = response.headers.get("x-request-id");
    const fail = (what: string) => {
      logFailure(what, response.status, requestId);
      return null;
    };
    if (!response.ok) {
      logFailure("API error", response.status, requestId);
      throw new Error("API error");
    }
    const parsed = responseSchema.safeParse(parseJson(body));
    if (!parsed.success) return fail("unknown response");
    const { status, usage, output } = parsed.data;
    if (usage) spent(usage);
    if (status !== "completed") return fail("status: " + status);
    const content = (output ?? []).flatMap(item => item.type === "message" ? item.content ?? [] : []);
    if (content.some(item => item.type === "refusal")) return fail("refusal");
    const text = content.filter(item => item.type === "output_text").map(item => item.text ?? "").join("");
    if (!text) return fail("no text");
    return parseJson(text) ?? fail("not JSON");
  };
}
