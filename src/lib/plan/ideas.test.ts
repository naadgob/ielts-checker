import { expect, test } from "vitest";
import { getIdeaPrompts } from "@/lib/content";
import { emptyDraft } from "@/lib/storage";
import { ideaLines, noteTarget, sendNote, setNote, startIdeas } from "./ideas";

test("teacher questions have stable, distinct keys across the two groups", () => {
  const groups = getIdeaPrompts();
  expect(groups.map(group => [group.id, group.prompts.length])).toEqual([["personal", 7], ["perspectives", 5]]);
  const ids = groups.flatMap(group => group.prompts.map(prompt => prompt.id));
  expect(new Set(["idea", ...ids]).size).toBe(13);
});

function draftWith(note: string, first = "", second = "") {
  const draft = emptyDraft("crime-1", new Date());
  draft.ideaNotes.note = note;
  draft.plan.body[0].ideas = first;
  draft.plan.body[1].ideas = second;
  return draft;
}

test("send, move and remove a note without changing manual ideas", () => {
  const draft = draftWith("Cheap", "", "Safe");
  const sent = sendNote(draft, "note", 0);
  expect(noteTarget(sent, "note")).toBe(0);
  expect(sent.plan.body[0].ideas).toBe("Cheap");
  expect(sendNote(sent, "note", 0)).toBe(sent);
  const moved = sendNote(sent, "note", 1);
  expect(moved.plan.body.map(body => body.ideas)).toEqual(["", "Safe\nCheap"]);
  const removed = sendNote(moved, "note", null);
  expect(removed.plan.body[1].ideas).toBe("Safe");
  expect(removed.ideaNotes.note).toBe("Cheap");
});

test("edit the sent line in place and remove it when emptied", () => {
  const edited = setNote(draftWith("Cheap", "Cheap\r\n  Fair  "), "note", "Cheaper");
  expect(edited.plan.body[0].ideas).toBe("Cheaper\r\n  Fair  ");
  expect(noteTarget(edited, "note")).toBe(0);
  expect(setNote(edited, "note", "  ").plan.body[0].ideas).toBe("  Fair  ");
});

test("collapse note whitespace only in the plan", () => {
  const draft = draftWith("It is\ncheap");
  const sent = sendNote(draft, "note", 0);
  expect(sent.plan.body[0].ideas).toBe("It is cheap");
  expect(sent.ideaNotes.note).toBe("It is\ncheap");
  expect(ideaLines("  Cheap \r\n \r\n Fair")).toEqual(["Cheap", "Fair"]);
});

test("a line edited in Plan is no longer linked and empty notes are not sent", () => {
  expect(noteTarget(draftWith("Cheap", "Very cheap"), "note")).toBeNull();
  const draft = draftWith(" ");
  expect(sendNote(draft, "note", 1)).toBe(draft);
  expect(setNote(draft, "missing", "")).toBe(draft);
});

function started(type: "discussion" | "problem-solution", ...written: string[]) {
  const draft = emptyDraft("crime-1", new Date());
  for (const id of written) draft.ideaNotes[id] = "note";
  return startIdeas(draft, getIdeaPrompts(), type);
}
const [personal, perspectives] = getIdeaPrompts().map(group => group.prompts.map(prompt => prompt.id));

test("an empty draft opens the first question of the group for the question type", () => {
  expect(started("discussion")).toEqual({ group: "personal", prompt: personal![0] });
  expect(started("problem-solution")).toEqual({ group: "perspectives", prompt: perspectives![0] });
});

test("notes only in perspectives open that group at the first question without a note", () => {
  expect(started("discussion", perspectives![0]!)).toEqual({ group: "perspectives", prompt: perspectives![1] });
});

test("notes in both groups keep the group for the question type", () => {
  expect(started("discussion", personal![0]!, perspectives![0]!)).toEqual({ group: "personal", prompt: personal![1] });
});

test("a full group has no open question; the idea field and blank notes do not count", () => {
  expect(started("discussion", ...personal!)).toEqual({ group: "personal", prompt: null });
  expect(started("discussion", "idea")).toEqual({ group: "personal", prompt: personal![0] });
  const draft = emptyDraft("crime-1", new Date());
  draft.ideaNotes[perspectives![0]!] = "  ";
  expect(startIdeas(draft, getIdeaPrompts(), "discussion")).toEqual({ group: "personal", prompt: personal![0] });
});
