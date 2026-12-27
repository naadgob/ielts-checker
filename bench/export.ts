// The packet for models that are run elsewhere: everything a request holds, nothing the people gave.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BenchError, loadEssays } from "./essays";
import { plan, requestName, variants } from "./variants";

const own = ["prompts", "essays", "pictures", "schemas", "requests.csv"];
const cell = (value: string) => /[",\n]/.test(value) ? `"${value.replaceAll("\"", "\"\"")}"` : value;

export async function exportPacket(folder: string, log: (line: string) => void = console.log) {
  const { essays } = await loadEssays(folder);
  // The same code as a run, so prompt, text and schema are the same to the byte. The model does not change them.
  const jobs = plan(essays, [], { models: ["luna"], variants: [...variants], efforts: ["medium"], anchors: false, repeat: 1 });
  const out = join(folder, "export");
  for (const name of own) rmSync(join(out, name), { recursive: true, force: true });
  for (const name of ["prompts", "essays", "pictures", "schemas", "answers"]) mkdirSync(join(out, name), { recursive: true });

  const rows = [["request", "prompt", "essay", "picture", "schema"]];
  for (const job of jobs) {
    const body = JSON.parse(job.body);
    const [system, user] = body.messages;
    const parts = typeof user.content === "string" ? [{ type: "text", text: user.content }] : user.content;
    const image = parts.find((part: any) => part.type === "image_url");
    const prompt = `prompts/${job.variant}-task${job.essay.task}${job.criterion ? "-" + job.criterion : ""}.md`;
    const essay = `essays/${job.essay.id}.md`;
    const schema = `schemas/${job.variant === "split" ? "criterion" : job.variant === "site" ? "site" : "review"}.json`;
    let picture = "";
    if (image) {
      const [, type, data] = /^data:image\/([a-z]+);base64,(.*)$/s.exec(image.image_url.url)!;
      picture = `pictures/${job.essay.id}.${type === "jpeg" ? "jpg" : type}`;
      writeFileSync(join(out, picture), Buffer.from(data!, "base64"));
    }
    writeFileSync(join(out, prompt), system.content);
    writeFileSync(join(out, essay), parts.find((part: any) => part.type === "text").text);
    writeFileSync(join(out, schema), JSON.stringify(body.response_format.json_schema.schema));
    rows.push([requestName(job), prompt, essay, picture, schema]);
  }
  writeFileSync(join(out, "requests.csv"), rows.map(row => row.map(cell).join(",")).join("\n") + "\n");
  log(`Essays: ${essays.length}, requests: ${jobs.length}. Packet: ${out}`);
  log("Answers go to export/answers/<model>/<request>.json, then: npm run bench:import -- --models <model>");
}

if (import.meta.main) {
  const folder = fileURLToPath(new URL("../graded/", import.meta.url));
  await exportPacket(folder).catch(error => {
    console.error(error instanceof BenchError ? error.message : `Failed: ${(error as Error).name}`);
    process.exitCode = 1;
  });
}
