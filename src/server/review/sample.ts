import sample1 from "../../../content/task1/sample-review.json";
import sample2 from "../../../content/task2/sample-review.json";
import { getTask, getTopics } from "@/lib/content";
import { taskPrompt } from "@/lib/taskText";
import type { ReviewSource } from "./index";

function sampleQuestion(task1: boolean) {
  if (task1) {
    const task = getTask(sample1.questionId);
    return task && taskPrompt(task);
  }
  return getTopics().flatMap(topic => topic.questions).find(item => item.id === sample2.questionId)?.prompt;
}

export const sampleSource: ReviewSource = {
  id: "sample",
  async run({ data }) {
    const sample = data === undefined ? sample2 : sample1;
    const question = sampleQuestion(data !== undefined);
    if (!question) throw new Error("Sample review question is missing");
    return { question, essay: sample.essay, answer: sample.answer };
  },
};
