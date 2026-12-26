import sample from "../../../content/task2/sample-review.json";
import { getTopics } from "@/lib/content";
import type { ReviewSource } from "./index";

export const sampleSource: ReviewSource = {
  id: "sample",
  async run() {
    const question = getTopics().flatMap(topic => topic.questions).find(item => item.id === sample.questionId);
    if (!question) throw new Error("Sample review question is missing");
    return { question: question.prompt, essay: sample.essay, answer: sample.answer };
  },
};
