// The packet for models that are run elsewhere: everything a request holds, nothing the people gave.
import { appendFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BenchError, loadEssays } from "./essays";
import { plan, requestName, variants } from "./variants";

const own = ["prompts", "essays", "pictures", "schemas", "requests.csv"];
const cell = (value: string) => /[",\n]/.test(value) ? `"${value.replaceAll("\"", "\"\"")}"` : value;

export async function exportPacket(folder: string, log: (line: string) => void = console.log, out = join(folder, "export"), fold = "") {
  const { essays, anchors } = await loadEssays(folder);
  // The same code as a run, so prompt, text and schema are the same to the byte. The model does not change them.
  const jobs = plan(essays, fold ? anchors : [], {
    models: ["luna"], variants: fold ? ["balanced", "calibrated"] : [...variants], efforts: ["medium"], anchors: !!fold, repeat: 1,
  });
  if (!fold) for (const name of own) rmSync(join(out, name), { recursive: true, force: true });
  for (const name of ["prompts", "essays", "pictures", "schemas", "answers"]) mkdirSync(join(out, name), { recursive: true });

  const rows = fold ? [] : [["request", "prompt", "essay", "picture", "schema"]];
  for (const job of jobs) {
    const body = JSON.parse(job.body);
    const [system, user] = body.messages;
    const parts = typeof user.content === "string" ? [{ type: "text", text: user.content }] : user.content;
    const image = parts.find((part: any) => part.type === "image_url");
    const prompt = `prompts/${job.variant}-task${job.essay.task}${job.criterion ? "-" + job.criterion : ""}${fold && "-examples" + fold}.md`;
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
    rows.push([requestName(job) + (fold && "_examples"), prompt, essay, picture, schema]);
  }
  (fold ? appendFileSync : writeFileSync)(join(out, "requests.csv"), rows.map(row => row.map(cell).join(",")).join("\n") + "\n");
  log(`Essays: ${essays.length}, requests: ${jobs.length}. Packet: ${out}`);
  log("Answers go to answers/<model>/<request>.json there, then: npm run bench:import -- --models <model> [--from <packet>]");
}

if (import.meta.main) {
  const folder = fileURLToPath(new URL("../graded/", import.meta.url));
  const out = process.argv[2] ?? join(folder, "export");
  // With marked examples too, once bench/folds.ts has made the folds.
  const all = async () => {
    await exportPacket(folder, console.log, out);
    for (const fold of ["1", "2"]) {
      const from = join(folder, "folds", fold);
      if (existsSync(from)) await exportPacket(from, console.log, out, fold);
    }
  };
  await all().catch(error => {
    console.error(error instanceof BenchError ? error.message : `Failed: ${(error as Error).name}`);
    process.exitCode = 1;
  });
}
