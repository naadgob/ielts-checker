import type { IdeaPromptGroup, Question } from "@/types/content";
import type { Draft } from "@/types/draft";

export type BodyIndex = 0 | 1;
const inline = (text: string) => text.trim().replace(/\s+/g, " ");

export function ideaLines(text: string): string[] {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

export function noteTarget(draft: Draft, noteId: string): BodyIndex | null {
  const note = inline(draft.ideaNotes[noteId] ?? "");
  if (!note || noteId === "idea") return null;
  const index = draft.plan.body.findIndex(body => ideaLines(body.ideas).some(line => inline(line) === note));
  return index === 0 || index === 1 ? index : null;
}

function updateIdeas(draft: Draft, index: BodyIndex, ideas: string): Draft {
  const body: Draft["plan"]["body"] = [...draft.plan.body];
  body[index] = { ...body[index], ideas };
  return { ...draft, plan: { ...draft.plan, body } };
}

function replaceLine(text: string, note: string, replacement: string): string {
  const lines = text.split("\n");
  const index = lines.findIndex(line => inline(line) === note);
  const ending = lines[index]?.endsWith("\r") ? "\r" : "";
  lines.splice(index, 1, ...(replacement ? [replacement + ending] : []));
  return lines.join("\n").replace(/\r$/, "");
}

export function setNote(draft: Draft, noteId: string, value: string): Draft {
  const previous = draft.ideaNotes[noteId] ?? "";
  if (value === previous) return draft;
  const target = noteTarget(draft, noteId);
  const updated = { ...draft, ideaNotes: { ...draft.ideaNotes, [noteId]: value } };
  const note = inline(value);
  if (target === null || inline(previous) === note) return updated;
  return updateIdeas(updated, target, replaceLine(draft.plan.body[target].ideas, inline(previous), note));
}

export function sendNote(draft: Draft, noteId: string, target: BodyIndex | null): Draft {
  const note = inline(draft.ideaNotes[noteId] ?? "");
  const previous = noteTarget(draft, noteId);
  if (noteId === "idea" || !note || previous === target) return draft;
  if (previous !== null) {
    draft = updateIdeas(draft, previous, replaceLine(draft.plan.body[previous].ideas, note, ""));
  }
  if (target === null) return draft;
  const existing = draft.plan.body[target].ideas;
  if (ideaLines(existing).some(line => inline(line) === note)) return draft;
  const separator = existing && !existing.endsWith("\n") ? (existing.includes("\r\n") ? "\r\n" : "\n") : "";
  return updateIdeas(draft, target, existing + separator + note);
}

export function startIdeas(draft: Draft, groups: IdeaPromptGroup[], type: Question["type"]): {
  group: IdeaPromptGroup["id"]; prompt: string | null;
} {
  const written = (id: string) => !!draft.ideaNotes[id]?.trim();
  const preferred = type === "problem-solution" ? "perspectives" : "personal";
  const started = groups.filter(group => group.prompts.some(({ id }) => written(id)));
  const group = (started.length === 1 ? started[0] : groups.find(item => item.id === preferred)) ?? groups[0]!;
  return { group: group.id, prompt: group.prompts.find(({ id }) => !written(id))?.id ?? null };
}
