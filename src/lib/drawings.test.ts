import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import drawings from "../../content/task1/drawings.json";
import { getTasks } from "./content";

const root = path.join(__dirname, "..", "..");
const manifest: Record<string, { sha256: string; files: Record<string, { width: number; height: number }> }> = drawings;
const redraw = "Run python scripts/charts/draw.py";

describe("Task 1 drawings", () => {
  it("are drawn from the tasks as they are now", () => {
    for (const { id } of getTasks()) {
      const source = readFileSync(path.join(root, "content", "task1", "tasks", id.replace(/^task1-/, "") + ".json"), "utf8");
      const sha256 = createHash("sha256").update(source.replaceAll("\r\n", "\n")).digest("hex");
      expect(manifest[id]?.sha256, redraw).toBe(sha256);
    }
    expect(Object.keys(manifest).length, redraw).toBe(getTasks().length);
  });

  it("have every file, for both themes and both widths", () => {
    const listed: string[] = [];
    for (const { id, visuals } of getTasks()) {
      const wanted = visuals.flatMap((visual, index) => ["table", "process"].includes(visual.type) ? [] :
        ["light", "dark"].flatMap(theme => ["wide", "narrow"].map(width => `${id}-${index + 1}-${theme}-${width}.svg`)));
      expect(Object.keys(manifest[id]?.files ?? {}).sort(), redraw).toEqual(wanted.sort());
      listed.push(...wanted);
    }
    for (const name of listed) expect(existsSync(path.join(root, "public", "task1", name)), name).toBe(true);
    expect(readdirSync(path.join(root, "public", "task1")).sort(), redraw).toEqual(listed.sort());
  });
});
