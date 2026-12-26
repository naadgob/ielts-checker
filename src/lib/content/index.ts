import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  articleSchema, ideaPromptGroupSchema, structureSchema, topicSchema,
  type Article, type IdeaPromptGroup, type StructureInfo, type Topic,
} from "@/types/content";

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

export function getStructures(): StructureInfo[] {
  return z.array(structureSchema).parse(JSON.parse(readFileSync(path.join(root, "structures.json"), "utf8")));
}

export function getIdeaPrompts(): IdeaPromptGroup[] {
  return z.array(ideaPromptGroupSchema).parse(JSON.parse(readFileSync(path.join(root, "idea-prompts.json"), "utf8")));
}
