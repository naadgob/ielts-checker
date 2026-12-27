export const gateway = "https://ai-gateway.vercel.sh/v1/chat/completions";

/** Nothing more can succeed: the key or the money. */
export class StopRun extends Error {}

export type Transport = { fetch: typeof fetch; key: string; sleep: (ms: number) => Promise<unknown> };
export type Sent = { json?: unknown; error?: string; attempts: number; ms: number };

const stops: Record<number, string> = {
  401: "The gateway did not take the key (401). Check AI_GATEWAY_API_KEY in .env.local.",
  402: "No money on the gateway account (402). Add credits.",
  403: "The gateway refused access (403). Check what the key is allowed to use.",
};

function pause(attempt: number, header?: string | null) {
  const seconds = header ? Number(header) : NaN;
  const wait = Number.isFinite(seconds) ? seconds * 1000 : header ? Date.parse(header) - Date.now() : NaN;
  return Math.min(120_000, Math.max(0, Number.isNaN(wait) ? 2000 * 2 ** (attempt - 1) : wait));
}

/** Up to two more tries, only for 429, 5xx and a broken connection. */
export async function send(body: string, { fetch, key, sleep }: Transport): Promise<Sent> {
  for (let attempts = 1; ; attempts++) {
    const started = Date.now();
    const done = (rest: { json?: unknown; error?: string }) => ({ ...rest, attempts, ms: Date.now() - started });
    let response: Response;
    let text: string;
    try {
      response = await fetch(gateway, {
        method: "POST", body, signal: AbortSignal.timeout(220_000),
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      });
      text = await response.text();
    } catch (error) {
      if (error instanceof StopRun) throw error;
      // A timeout may be paid for already: do not send it again.
      if ((error as Error).name === "TimeoutError") return done({ error: "timeout" });
      if (attempts > 2) return done({ error: "network error" });
      await sleep(pause(attempts));
      continue;
    }
    const { status } = response;
    if (stops[status]) throw new StopRun(stops[status]);
    if ((status === 429 || status >= 500) && attempts <= 2) {
      await sleep(pause(attempts, response.headers.get("retry-after")));
      continue;
    }
    if (!response.ok) return done({ error: `HTTP ${status}: ${text.replaceAll(key, "***").slice(0, 300)}` });
    try {
      return done({ json: JSON.parse(text) });
    } catch {
      return done({ error: "response is not JSON" });
    }
  }
}
