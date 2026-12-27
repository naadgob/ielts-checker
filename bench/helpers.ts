// For tests only: invented essays in a temporary folder.
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const essayText = (mark: string) =>
  `Invented text ${mark}. Many people think that cities are good places to live for young families today.\n\n`
  + "In conclusion, I agree with this opinion because the city gives more work and more schools to children.";

export const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

/** Writes {name: object} as graded/name.json into a new folder. */
export async function folderWith(files: Record<string, unknown>) {
  const folder = await mkdtemp(join(tmpdir(), "bench-"));
  await mkdir(join(folder, "anchors"));
  for (const [name, value] of Object.entries(files)) {
    await writeFile(join(folder, name), Buffer.isBuffer(value) ? value : JSON.stringify(value));
  }
  return folder;
}

export const task2 = (mark: string, more: object = {}) =>
  ({ task: 2, question: "Is city life better?", essay: essayText(mark), band: 6, ...more });
