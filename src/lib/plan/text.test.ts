import { expect, test } from "vitest";
import { getOutline } from "@/lib/essay/outline";
import { emptyDraft } from "@/lib/storage";
import { paragraphRoles } from "@/types/draft";
import { focusSentence, roleDetails } from "./roles";
import { planProgress, planText } from "./text";

test("each role has labels and produces a focus sentence", () => {
  for (const role of Object.values(paragraphRoles).flat()) {
    expect(roleDetails[role].every(Boolean)).toBe(true);
    expect(focusSentence(role, "")).toBe("This paragraph is only about " + roleDetails[role][1] + ".");
  }
  expect(focusSentence("positive", "wearing Western style")).toBe("This paragraph is only about the positive side: wearing Western style.");
  expect(focusSentence(null, "free time!")).toBe("This paragraph is only about free time!");
  expect(focusSentence(null, "")).toBe("Choose what this paragraph is about.");
});

test("only nonblank essay fields count toward progress", () => {
  const { plan } = emptyDraft("crime-1", new Date());
  expect(planProgress(plan, 2)).toEqual([0, 0, 0, 0]);
  plan.introduction = { paraphrase: "Topic", position: "  " };
  plan.body[0] = { about: "Notes", role: "agree", ideas: "Notes", topicSentence: "First", explanation: "", example: " ", link: "" };
  expect(planProgress(plan, 2)).toEqual([0.5, 0.25, 0, 0]);
  plan.body[0] = { ...plan.body[0], explanation: "Reason", example: "Example", link: "Link" };
  expect(planProgress(plan, 2)).toEqual([0.5, 1, 0, 0]);
});

test("plan text forms one line per paragraph and lists missing slots", () => {
  const { plan } = emptyDraft("crime-1", new Date());
  expect(planText(plan, 2)).toEqual({ text: "", missing: ["intro", "body-1", "body-2", "conclusion"] });
  plan.introduction = { paraphrase: "An introduction.", position: "My position." };
  plan.body[1].topicSentence = "Second\nbody.";
  plan.conclusion = { summary: "A summary.", answer: "My answer." };
  expect(planText(plan, 2)).toEqual({
    text: "An introduction. My position.\nSecond body.\nA summary. My answer.",
    missing: ["body-1"],
  });
  plan.body[0].topicSentence = "First body.";
  expect(planText(plan, 2).missing).toEqual([]);
  expect(getOutline(planText(plan, 2).text, 2).map(part => part.slot)).toEqual(["intro", "body-1", "body-2", "conclusion"]);
});
