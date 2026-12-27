// No "server-only" here: scripts/compare-reviews.mjs loads this file too.
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getParagraphs } from "@/lib/essay/outline";
import { countWords } from "@/lib/essay/words";
import { rawReviewSchema } from "@/types/review";
import { reviewTask1Input, reviewTask1Prompt } from "../prompts/review-task1";
import { reviewTask2Input, reviewTask2Prompt } from "../prompts/review-task2";
import type { ReviewSource } from "./index";

/** The key, only when students may get an AI check. Without it they see the example. */
export const studentKey = () => process.env.AI_REVIEW === "on" && process.env.ANTHROPIC_API_KEY || null;

export function createClient(apiKey: string) {
  // The SDK log stays off: at debug level it writes the essay.
  return new Anthropic({ apiKey, timeout: 100_000, maxRetries: 1, logLevel: "off" });
}

export type Usage = Pick<Anthropic.Usage, "input_tokens" | "output_tokens">;

// Never the essay, the key or a name: only what failed.
function log(what: string, status?: number, requestId?: string | null) {
  console.error("AI review failed.", what, status ?? "", requestId ?? "");
}

function readAnswer(message: Anthropic.Message & { _request_id?: string | null }): unknown {
  const fail = (what: string) => {
    log(what, undefined, message._request_id);
    return null;
  };
  if (message.stop_reason !== "end_turn") return fail("stop_reason: " + message.stop_reason);
  const block = message.content.find(item => item.type === "text");
  if (!block) return fail("no text");
  try {
    return JSON.parse(block.text);
  } catch {
    return fail("not JSON");
  }
}

/** "spent" is called for every answer the API gave, usable or not: it is paid for. */
export function aiSource(client: Anthropic, spent: (usage: Usage) => void = () => {}): ReviewSource {
  return {
    id: "ai",
    async run({ question, essay, data, pictures }) {
      const paragraphs = getParagraphs(essay).map(({ start, end }) => essay.slice(start, end));
      const words = countWords(essay);
      const text = data === undefined
        ? reviewTask2Input(question, paragraphs, words) : reviewTask1Input(question, data, paragraphs, words);
      // The pictures stand before the words that are about them.
      const content = pictures?.length ? [
        ...pictures.map(picture => ({ type: "image" as const,
          source: { type: "base64" as const, media_type: picture.type, data: picture.data } })),
        { type: "text" as const, text },
      ] : text;
      let message;
      try {
        // Not parse(): it throws on a cut-off answer, and the tokens of that answer are lost.
        message = await client.messages.create({
          model: "claude-sonnet-5-6",
          max_tokens: 16000,
          system: data === undefined ? reviewTask2Prompt : reviewTask1Prompt,
          messages: [{ role: "user", content }],
          output_config: { effort: "medium", format: zodOutputFormat(rawReviewSchema) },
        // Both tries and the pause between them end before the route's 240 seconds.
        }, { signal: AbortSignal.timeout(220_000) });
      } catch (error) {
        const { status, requestID } = error instanceof Anthropic.APIError ? error : {} as Partial<Anthropic.APIError>;
        const kind = error instanceof Anthropic.APIConnectionError || error instanceof Anthropic.APIUserAbortError
          ? "no answer" : status === 400 || status === 401
            ? "The API refused our request: check the key and the code." : "API error";
        log(kind, status, requestID);
        throw error;
      }
      spent(message.usage);
      return { question, essay, answer: readAnswer(message) };
    },
  };
}
