import { describe, expect, it } from "vitest";
import { rawReviewSchema } from "@/types/review";
import { loadEssays } from "./essays";
import { folderWith, png, task2 } from "./helpers";
import { paidDefault } from "./models";
import { plan, requestSchema, variants } from "./variants";

const all = { models: paidDefault, variants: [...variants], efforts: ["medium"], anchors: true, repeat: 1 };

async function jobs(band: number, source: string) {
  const folder = await folderWith({
    "m.png": png,
    "one.json": { task: 1, question: "Describe.", essay: "First invented text.", picture: "m.png", band, source },
    "two.json": task2("two", { band, source }),
    "anchors/e1.json": { task: 1, question: "Describe.", essay: "Example one.", data: "A: 1", band: 5 },
    "anchors/e2.json": task2("example"),
  });
  const { essays, anchors } = await loadEssays(folder);
  return plan(essays, anchors, all);
}

describe("plan", () => {
  it("never sends the human bands or the source", async () => {
    const first = await jobs(8.5, "https://secret.example/marked");
    for (const job of first) {
      expect(job.body).not.toContain("secret.example");
      expect(job.body).not.toContain("8.5");
    }
    // Other bands of the same essays change nothing that is sent.
    expect((await jobs(3, "other")).map(job => job.body)).toEqual(first.map(job => job.body));
    // 2 essays, 6 models: site, strict, balanced and four of split.
    expect(first).toHaveLength(2 * 6 * 7);
  });

  it("sets the effort the way each model needs it, without temperature", async () => {
    for (const job of await jobs(6, "")) {
      const body = JSON.parse(job.body);
      expect(body).not.toHaveProperty("temperature");
      if (job.model === "gemini") {
        expect(body.providerOptions.google.thinkingConfig.thinkingLevel).toBe("medium");
        expect(body).not.toHaveProperty("reasoning");
      } else expect(body.reasoning).toEqual({ effort: "medium" });
    }
  });

  it("puts evidence and limit before the band and sends no limits", async () => {
    for (const job of await jobs(6, "")) {
      const { schema } = JSON.parse(job.body).response_format.json_schema;
      expect(JSON.stringify(schema)).not.toMatch(/"(\$schema|minimum|maximum|minLength|maxLength|pattern)"/);
      if (job.variant === "site") continue;
      const criterion = job.variant === "split" ? schema : schema.properties.criteria.properties.task;
      expect(Object.keys(criterion.properties).slice(0, 3)).toEqual(["evidence", "limit", "band"]);
      expect(criterion.required).toEqual(Object.keys(criterion.properties));
      expect(criterion.additionalProperties).toBe(false);
    }
  });

  it("keeps the order of the site schema", () => {
    expect(Object.keys((requestSchema(rawReviewSchema) as any).properties)).toEqual(["next", "criteria", "corrections"]);
  });
});
