/** $ for 1M tokens. No cache discount: the models are compared on equal terms. */
export const models = {
  haiku: { id: "anthropic/claude-haiku-5.5", only: "anthropic", input: 0.1, output: 0.5 },
  luna: { id: "openai/gpt-6-luna", only: "openai", input: 0.1, output: 0.5 },
  terra: { id: "openai/gpt-6.1-terra", only: "openai", input: 1, output: 5 },
  // The price from 2027-01-01, until then it is half.
  gemini: { id: "google/gemini-3.8-flash", only: "google", input: 1.5, output: 7.5 },
  sonnet: { id: "anthropic/claude-sonnet-5.6", only: "anthropic", input: 2, output: 10 },
  opus: { id: "anthropic/claude-opus-5.6", only: "anthropic", input: 4, output: 20 },
  // Only when asked for by name.
  haiku45: { id: "anthropic/claude-haiku-4.5", only: "anthropic", input: 1, output: 5 },
  sonnet55: { id: "anthropic/claude-sonnet-5.5", only: "anthropic", input: 2, output: 10 },
  sonnet5: { id: "anthropic/claude-sonnet-5", only: "anthropic", input: 2, output: 10 },
  sol: { id: "openai/gpt-6.2-sol", only: "openai", input: 2, output: 10 },
  astra: { id: "openai/gpt-6.3-astra", only: "openai", input: 8, output: 40 },
} as const;

export type ModelKey = keyof typeof models;
export const modelKeys = Object.keys(models) as ModelKey[];
export const paidDefault: ModelKey[] = ["haiku", "luna", "terra", "gemini", "sonnet", "opus"];
// What "claude -p" can run on the subscription. Opus only when asked for.
export const subscriptionModels: ModelKey[] = ["haiku", "haiku45", "sonnet", "sonnet55", "sonnet5", "opus"];
export const subscriptionDefault = subscriptionModels.filter(model => model !== "opus");
export const efforts = ["minimal", "low", "medium", "high", "xhigh", "max"];

export const cost = (model: ModelKey, input: number, output: number) =>
  (input * models[model].input + output * models[model].output) / 1e6;
