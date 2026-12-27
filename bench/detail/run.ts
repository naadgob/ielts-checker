// The detailed analysis on the Claude subscription: node --import ./bench/register.mjs bench/detail/run.ts <packet> <name> <model> <effort> [ending of the request name]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { claudeFetch } from "../claude";

const [packet, name, model, effort, ending = ""] = process.argv.slice(2) as [string, string, string, string, string?];
const out = join(packet, "answers", name);
mkdirSync(out, { recursive: true });
const read = (file: string) => readFileSync(join(packet, file), "utf8");
const fetch = claudeFetch();
const rows = read("requests.csv").trim().split(/\r?\n/).slice(1).map(line => line.split(",") as [string, string, string, string, string]);
const left = rows.filter(([request]) => request.endsWith(ending) && !existsSync(join(out, request + ".json")));

async function one([request, prompt, essay, picture, schema]: (typeof rows)[number]) {
  const content: unknown[] = [];
  if (picture) {
    const type = extname(picture) === ".png" ? "png" : "jpeg";
    content.push({ type: "image_url", image_url: { url: `data:image/${type};base64,${readFileSync(join(packet, picture)).toString("base64")}` } });
  }
  content.push({ type: "text", text: read(essay) });
  const started = Date.now();
  const response = await fetch("", {
    method: "POST", signal: AbortSignal.timeout(540_000),
    body: JSON.stringify({
      model, reasoning: { effort }, messages: [{ role: "system", content: read(prompt) }, { role: "user", content }],
      response_format: { json_schema: { schema: JSON.parse(read(schema)) } },
    }),
  });
  if (!response.ok) throw new Error(`${request}: ${response.status}`);
  const json: any = await response.json();
  const text = json.choices[0].message.content;
  if (!text) throw new Error(`${request}: ${json.choices[0].finish_reason}`);
  const usage = json.usage;
  writeFileSync(join(out, request + ".usage.json"), JSON.stringify({
    input: usage.prompt_tokens, output: usage.completion_tokens, reasoning: usage.completion_tokens_details.reasoning_tokens,
  }));
  writeFileSync(join(out, request + ".json"), text);
  console.log(basename(essay), `${Math.round((Date.now() - started) / 1000)} s`, JSON.stringify(usage));
}

const queue = [...left];
await Promise.all([1, 2, 3].map(async () => {
  for (let row = queue.shift(); row; row = queue.shift()) {
    await one(row).catch(error => {
      console.error(String(error.message).slice(0, 300));
      if (error.name === "StopRun" || error.constructor.name === "StopRun") queue.length = 0;
    });
  }
}));
