import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  articleSchema, ideaPromptGroupSchema, sampleEssaySchema, structureSchema, topicSchema,
  detailPromptsSchema, task1PhraseSchema, task1Schema,
  type Article, type IdeaPromptGroup, type PhraseGroup, type SampleEssay, type StructureInfo, type Task1, type Task1Kind, type Topic,
} from "@/types/content";

const root = path.join(process.cwd(), "content", "task2");
const root1 = path.join(process.cwd(), "content", "task1");
type Task = "task1" | "task2";

// The path starts with "content" right here: the build traces only that folder.
function load<T>(task: Task, folder: string, schema: z.ZodType<T>): T[] {
  const dir = path.join(process.cwd(), "content", task, folder);
  return readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => {
      const result = schema.safeParse(JSON.parse(readFileSync(path.join(dir, file), "utf8")));
      if (!result.success) throw new Error(`content/${task}/${folder}/${file}: ${result.error.message}`);
      return result.data;
    });
}

/** В порядке из order.json, где названы все. */
function ordered<T extends { id: string }>(task: Task, items: T[]): T[] {
  const name = `content/${task}/order.json`;
  const order: string[] = JSON.parse(readFileSync(path.join(process.cwd(), "content", task, "order.json"), "utf8"));
  const byId = new Map(items.map((item) => [item.id, item]));
  const sorted = order.map((id) => {
    const item = byId.get(id);
    if (!item) throw new Error(`${name}: нет "${id}"`);
    return item;
  });
  if (sorted.length !== byId.size) throw new Error(`${name}: указаны не все`);
  return sorted;
}

/** Темы в порядке учителя: content/task2/order.json. */
export const getTopics = (): Topic[] => ordered("task2", load("task2", "topics", topicSchema));
export const getArticles = (): Article[] => load("task2", "articles", articleSchema);
export const getSampleEssays = (topicId: string): SampleEssay[] =>
  load("task2", "essays", sampleEssaySchema).filter(essay => essay.topicId === topicId);

export function getStructures(): StructureInfo[] {
  return z.array(structureSchema).parse(JSON.parse(readFileSync(path.join(root, "structures.json"), "utf8")));
}

export function getIdeaPrompts(): IdeaPromptGroup[] {
  return z.array(ideaPromptGroupSchema).parse(JSON.parse(readFileSync(path.join(root, "idea-prompts.json"), "utf8")));
}

export const getTasks = (): Task1[] => ordered("task1", load("task1", "tasks", task1Schema));
export const getTask = (id: string) => getTasks().find((task) => task.id === id);

function read1<T>(file: string, schema: z.ZodType<T>): T[] {
  return z.array(schema).parse(JSON.parse(readFileSync(path.join(root1, file), "utf8")));
}

export function getTaskPhrases(kind: Task1Kind): PhraseGroup[] {
  return read1("language.json", task1PhraseSchema).filter((group) => group.kinds.includes(kind))
    .map(({ part, meaning, phrases }) => ({ part, meaning, phrases }));
}

export function getDetailPrompts(kind: Task1Kind) {
  return read1("detail-prompts.json", detailPromptsSchema).flatMap((group) => group.kinds.includes(kind) ? group.prompts : []);
}
