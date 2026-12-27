import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { BenchError } from "./essays";
import { main } from "./run";

/**
 * Marked examples without a leak. No text is ever an example for itself: the essays are split into folds, and those of
 * one fold are examples only for the others. The answers go to graded/folds/<1|2>/runs/, for other lists of
 * examples empty graded/folds/ first.
 * node --import ./bench/register.mjs bench/folds.ts T1-02,T1-10,T1-06,T2-05,T2-09,T2-02 T1-04,... -- <bench arguments>
 */
const graded = fileURLToPath(new URL("../graded/", import.meta.url));
const args = process.argv.slice(2);
const cut = args.indexOf("--");
if (cut !== 2) throw new BenchError("Two lists of examples, then --, then the arguments of the bench.");
const folds = args.slice(0, 2).map(list => list.split(","));
const names = (await readdir(graded)).filter(name => name.endsWith(".json")).map(name => name.slice(0, -5));

for (const [i, examples] of folds.entries()) {
  const other = folds[1 - i]!;
  // Each essay is checked once: the examples of the other fold here, the rest shared out by turns.
  const rest = names.filter(name => !folds.flat().includes(name)).filter((_, at) => at % 2 === i);
  const folder = join(graded, "folds", String(i + 1));
  await mkdir(join(folder, "anchors"), { recursive: true });
  for (const [list, to] of [[[...other, ...rest], folder], [examples, join(folder, "anchors")]] as const) {
    for (const name of list) {
      const text = await readFile(join(graded, name + ".json"), "utf8");
      await writeFile(join(to, name + ".json"), text);
      const { picture } = JSON.parse(text);
      if (picture && !existsSync(join(to, picture))) await copyFile(join(graded, picture), join(to, picture));
    }
  }
  await main([...args.slice(cut + 1), "--anchors"], folder, undefined);
}
