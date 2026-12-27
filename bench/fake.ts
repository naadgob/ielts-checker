import { createHash } from "node:crypto";

/** A "fetch" that invents the answers. The same requests in the same order give the same answers. */
export function fakeFetch(): typeof fetch {
  const seen = new Map<string, number>();
  return async (_url, init) => {
    const body = String(init?.body);
    const times = (seen.get(body) ?? 0) + 1;
    seen.set(body, times);
    const random = createHash("sha256").update(body + times).digest();
    const request = JSON.parse(body);
    const user = request.messages[1].content;
    const text: string = typeof user === "string" ? user : user.find((part: { type: string }) => part.type === "text").text;
    const words = /<paragraph number="1">\s*(\S+ \S+)/.exec(text)?.[1] ?? "words";
    const band = (i: number) => 4 + (random[i]! % 4);
    const reasons = { evidence: "Invented evidence.", limit: "Invented limit." };
    const note = (quote: string | null) => ({ text: "Invented note.", quote: quote === null ? null : { paragraph: 1, text: quote } });
    const { name, schema } = request.response_format.json_schema;
    const reasoned = !!schema.properties.criteria?.properties.task.properties.evidence;
    const criterion = (i: number) => ({
      ...(reasoned && reasons), band: band(i),
      good: note(random[10 + i]! % 8 ? words : "words that are not there"), improve: note(null),
    });
    const answer = name === "criterion" ? { ...reasons, band: band(0) } : {
      next: "Invented advice.",
      criteria: { task: criterion(0), coherence: criterion(1), vocabulary: criterion(2), grammar: criterion(3) },
      corrections: [],
    };
    // One answer in twenty is broken, so the report has refusals to show.
    const content = random[20]! < 13 ? "{ broken" : JSON.stringify(answer);
    return Response.json({
      model: "fake/" + request.model,
      choices: [{ finish_reason: "stop", message: { content } }],
      usage: {
        prompt_tokens: name === "criterion" ? 2000 : 3000, completion_tokens: name === "criterion" ? 700 : 2000,
        completion_tokens_details: { reasoning_tokens: 300 },
      },
    });
  };
}
