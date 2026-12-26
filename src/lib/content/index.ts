import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { z } from "zod";
import { articleSchema, topicSchema, type Article, type Topic } from "@/types/content";

const root = path.join(process.cwd(), "content", "task2");

function load<T>(folder: string, schema: z.ZodType<T>): T[] {
  const dir = path.join(root, folder);
  return readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => {
      const result = schema.safeParse(JSON.parse(readFileSync(path.join(dir, file), "utf8")));
      if (!result.success) throw new Error(`content/task2/${folder}/${file}: ${result.error.message}`);
      return result.data;
    });
}

/** Темы в порядке учителя: content/task2/order.json. */
export function getTopics(): Topic[] {
  const order: string[] = JSON.parse(readFileSync(path.join(root, "order.json"), "utf8"));
  const byId = new Map(load("topics", topicSchema).map((topic) => [topic.id, topic]));
  const topics = order.map((id) => {
    const topic = byId.get(id);
    if (!topic) throw new Error(`content/task2/order.json: нет темы "${id}"`);
    return topic;
  });
  if (topics.length !== byId.size) throw new Error("content/task2/order.json: указаны не все темы");
  return topics;
}
export const getArticles = (): Article[] => load("articles", articleSchema);
