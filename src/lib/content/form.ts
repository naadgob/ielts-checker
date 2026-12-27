import { z } from "zod";
import { rubric } from "@/lib/taskText";
import { questionTypes, task1Kinds, type Article, type PhraseGroup, type Task1, type Topic, type Visual } from "@/types/content";

/**
 * The teacher's forms: the content's shape with every field as typed, empty ones included.
 * Field names in errors are paths ("questions.0.prompt"), the same as the ids of the inputs.
 */

const string = z.string();
const group = z.strictObject({
  meaning: string,
  phrases: z.array(z.strictObject({ phrase: string, example: string, note: string, fromArticle: z.boolean().optional() })),
});
const side = z.strictObject({ label: string, points: z.array(string) });
const example = z.strictObject({ subject: string, keyIssue: string, position: string });
const paragraph = z.strictObject({ topicSentence: string, explanation: string, example: string, link: string });

export const topicFormSchema = z.strictObject({
  name: string, category: string, title: string, source: string, text: string,
  articleIds: z.array(string),
  questions: z.array(z.strictObject({ id: string, type: string, prompt: string, example })),
  collocations: z.array(z.strictObject({ phrase: string, meaning: string })),
  phraseGroups: z.array(group),
  ideas: z.strictObject({ first: side, second: side }),
  modelParagraph: paragraph,
});
export const articleFormSchema = z.strictObject({
  title: string,
  source: z.strictObject({ name: string, url: string }),
  sections: z.array(z.strictObject({ heading: string, text: string })),
  glossary: z.array(z.strictObject({ term: string, partOfSpeech: string, meaning: string, example: string })),
  ideas: z.array(z.strictObject({ title: string, explanation: string, inEssay: string })),
  phraseGroups: z.array(group),
});

const picture = z.strictObject({ picture: string, width: z.number(), height: z.number(), title: string, numbers: string });
export const taskFormSchema = z.strictObject({
  name: string, kind: string, prompt: string, pictures: z.array(picture), example,
});

export type TaskForm = z.infer<typeof taskFormSchema>;
export type PictureForm = TaskForm["pictures"][number];
export type TopicForm = z.infer<typeof topicFormSchema>;
export type ArticleForm = z.infer<typeof articleFormSchema>;
export type GroupForm = z.infer<typeof group>;
export type QuestionForm = TopicForm["questions"][number];
export interface FieldError { field: string; message: string }

export const blankQuestion = (): QuestionForm => ({ id: "", type: "", prompt: "", example: { subject: "", keyIssue: "", position: "" } });
export const blankPhrase = (): GroupForm["phrases"][number] => ({ phrase: "", example: "", note: "" });
export const blankGroup = (): GroupForm => ({ meaning: "", phrases: [blankPhrase()] });
export const blankTopic = (): TopicForm => ({
  name: "", category: "", title: "", source: "", text: "", articleIds: [], questions: [blankQuestion()],
  collocations: [{ phrase: "", meaning: "" }], phraseGroups: [],
  ideas: { first: { label: "", points: [""] }, second: { label: "", points: [""] } },
  modelParagraph: { topicSentence: "", explanation: "", example: "", link: "" },
});
export const blankArticle = (): ArticleForm => ({
  title: "", source: { name: "", url: "" }, sections: [{ heading: "", text: "" }],
  glossary: [{ term: "", partOfSpeech: "", meaning: "", example: "" }], ideas: [], phraseGroups: [],
});

const groupForm = (value: PhraseGroup): GroupForm => ({
  meaning: value.meaning,
  phrases: value.phrases.map(({ note = "", ...phrase }) => ({ ...phrase, note })),
});

export function topicToForm({ id: _, questions, phraseGroups, modelParagraph, ...topic }: Topic): TopicForm {
  const blank = blankTopic();
  return {
    ...topic,
    questions: questions.map(question => ({ ...question, example: question.example ?? blankQuestion().example })),
    phraseGroups: phraseGroups.map(groupForm),
    ideas: topic.ideas,
    modelParagraph: modelParagraph ?? blank.modelParagraph,
  };
}

export function articleToForm({ id: _, phraseGroups, ...article }: Article): ArticleForm {
  return { ...article, phraseGroups: phraseGroups.map(groupForm) };
}

export const maxPictures = 3;
export const blankTask = (): TaskForm => ({
  name: "", kind: "", prompt: "", pictures: [], example: { subject: "", keyIssue: "", position: "" },
});

/** The site's own drawings are not in the form: the server keeps them by itself. */
export function taskToForm({ name, kind, prompt, visuals, example }: Task1): TaskForm {
  return {
    name, kind, prompt,
    pictures: visuals.flatMap(visual => visual.type === "picture"
      ? [{ picture: visual.picture, width: visual.width, height: visual.height, title: visual.title, numbers: visual.numbers ?? "" }] : []),
    example: example ?? blankTask().example,
  };
}

/** Whether a form row contains text the teacher would lose by removing it. */
export function hasRowText(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  if (value === null || typeof value !== "object") return false;
  return Object.entries(value).some(([key, child]) => key !== "id" && key !== "type" && hasRowText(child));
}

const clean = (value: string) => value.replace(/\r\n?/g, "\n").trim();
const filled = (...values: string[]) => values.some(value => value.trim());
const cleanAll = <T extends Record<string, string>>(row: T) =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [key, clean(value)])) as T;
/** Rows with nothing in them are dropped. */
const rows = <T extends Record<string, string>>(list: T[]) => list.map(cleanAll).filter(row => filled(...Object.values(row)));

const phraseFilled = (phrase: GroupForm["phrases"][number]) => filled(phrase.phrase, phrase.example, phrase.note);
const groupFilled = (value: GroupForm) => filled(value.meaning) || value.phrases.some(phraseFilled);

function cleanGroups(groups: GroupForm[]): PhraseGroup[] {
  return groups.filter(groupFilled).map(value => ({
    meaning: clean(value.meaning),
    phrases: value.phrases.filter(phraseFilled).map(({ phrase, example, note, fromArticle }) => ({
      phrase: clean(phrase), example: clean(example),
      ...(fromArticle === undefined ? {} : { fromArticle }),
      ...(filled(note) ? { note: clean(note) } : {}),
    })),
  }));
}

/** A new question gets its id from newId. The result still has to pass the content's schema. */
export function cleanTopic(form: TopicForm, id: string, newId: () => string): Topic {
  const model = cleanAll(form.modelParagraph);
  return {
    id,
    category: clean(form.category), name: clean(form.name), title: clean(form.title), source: clean(form.source), text: clean(form.text),
    collocations: rows(form.collocations),
    phraseGroups: cleanGroups(form.phraseGroups),
    ideas: {
      first: { label: clean(form.ideas.first.label), points: form.ideas.first.points.map(clean).filter(Boolean) },
      second: { label: clean(form.ideas.second.label), points: form.ideas.second.points.map(clean).filter(Boolean) },
    },
    questions: form.questions.filter(questionFilled).map(question => ({
      id: question.id || newId(),
      type: question.type as Topic["questions"][number]["type"],
      prompt: clean(question.prompt),
      ...(filled(...Object.values(question.example)) ? { example: cleanAll(question.example) } : {}),
    })),
    ...(filled(...Object.values(model)) ? { modelParagraph: model } : {}),
    articleIds: form.articleIds,
  };
}

export function cleanArticle(form: ArticleForm, id: string): Article {
  return {
    id,
    title: clean(form.title),
    source: cleanAll(form.source),
    sections: rows(form.sections),
    glossary: rows(form.glossary),
    ideas: rows(form.ideas),
    phraseGroups: cleanGroups(form.phraseGroups),
  };
}

// The exam's standing words. The site adds them itself, so a whole task pasted in must not have them twice.
const loose = (words: string) => words.replace(/\. /g, "\\.?\\s*").replace(/\.$/, "\\.?").replace(/ /g, "\\s+")
  .replace("Summarise", "Summari[sz]e");
const opening = new RegExp("^\\s*" + loose("You should spend about 20 minutes on this task."), "i");
const ending = new RegExp("(?:\\s*" + loose(rubric.trim()) + ")+\\s*$", "i");

/** Pictures replace the drawings. Without any, the given drawings stay. */
export function cleanTask(form: TaskForm, id: string, drawings: Visual[]): Task1 {
  return {
    id,
    kind: form.kind as Task1["kind"],
    name: clean(form.name),
    prompt: clean(clean(form.prompt).replace(opening, "").replace(ending, "")),
    visuals: form.pictures.length ? form.pictures.map(({ picture, width, height, title, numbers }) => ({
      type: "picture" as const, title: clean(title), picture: picture.toLowerCase(), width, height,
      ...(filled(numbers) ? { numbers: clean(numbers) } : {}),
    })) : drawings,
    ...(filled(...Object.values(form.example)) ? { example: cleanAll(form.example) } : {}),
  };
}

const questionFilled = (question: QuestionForm) => filled(question.type, question.prompt, ...Object.values(question.example));

type Add = (field: string, message: string) => void;

function collect(check: (add: Add) => void) {
  const errors: FieldError[] = [];
  check((field, message) => errors.push({ field, message }));
  return errors;
}

/** Every listed field is needed once the row has anything in it. */
function needAll(add: Add, path: string, row: Record<string, string>, names: Record<string, string>, rest: string) {
  if (!filled(...Object.values(row))) return;
  for (const [key, name] of Object.entries(names)) {
    if (!filled(row[key] ?? "")) add(`${path}.${key}`, `Write ${name}, or ${rest}.`);
  }
}

function checkGroups(add: Add, groups: GroupForm[]) {
  groups.forEach((value, index) => {
    if (!groupFilled(value)) return;
    const path = `phraseGroups.${index}`;
    if (!filled(value.meaning)) add(path + ".meaning", "Write the meaning these phrases share.");
    if (!value.phrases.some(phraseFilled)) add(path + ".phrases.0.phrase", "Add one phrase or more, or remove this group.");
    value.phrases.forEach((phrase, number) => {
      if (!phraseFilled(phrase)) return;
      if (!filled(phrase.phrase)) add(`${path}.phrases.${number}.phrase`, "Write the phrase, or clear this row.");
      if (!filled(phrase.example)) add(`${path}.phrases.${number}.example`, "Write an example sentence with this phrase.");
    });
  });
}

/** In the order of the form, so the first one is the one to focus. */
export function checkTopic(form: TopicForm) {
  return collect(add => {
    if (!filled(form.name)) add("name", "Write the name of the topic.");
    if (!filled(form.category)) add("category", "Choose a category.");
    if (!form.questions.some(questionFilled)) add("questions.0.prompt", "Add one question or more.");
    form.questions.forEach((question, index) => {
      if (!questionFilled(question)) return;
      const path = `questions.${index}`;
      if (!filled(question.prompt)) add(path + ".prompt", "Write the question.");
      if (!(questionTypes as readonly string[]).includes(question.type)) add(path + ".type", "Choose the type of the question.");
      needAll(add, path + ".example", question.example,
        { subject: "the general topic", keyIssue: "the key issue", position: "the position" }, "clear all three fields");
    });
    if (!filled(form.title)) add("title", "Write a title for the reading text.");
    if (!filled(form.text)) add("text", "Write the reading text.");
    form.collocations.forEach((row, index) => needAll(add, `collocations.${index}`, row,
      { phrase: "the phrase", meaning: "the meaning" }, "clear this row"));
    checkGroups(add, form.phraseGroups);
    for (const key of ["first", "second"] as const) {
      if (form.ideas[key].points.some(point => filled(point)) && !filled(form.ideas[key].label)) {
        add(`ideas.${key}.label`, "Write a name for this side.");
      }
    }
    needAll(add, "modelParagraph", form.modelParagraph,
      { topicSentence: "the topic sentence", explanation: "the explanation", example: "the example", link: "the link back" },
      "clear all four fields");
  });
}

/** With drawings of the site, a task needs no picture. */
export function checkTask(form: TaskForm, hasDrawings: boolean) {
  return collect(add => {
    if (!filled(form.name)) add("name", "Write a name for the list.");
    if (!(task1Kinds as readonly string[]).includes(form.kind)) add("kind", "Choose the type of the task.");
    if (!filled(cleanTask(form, "", []).prompt)) add("prompt", "Write the task text.");
    if (!form.pictures.length && !hasDrawings) add("pictures", "Add a picture.");
    if (form.pictures.length > maxPictures) add("pictures", `Use ${maxPictures} pictures or fewer.`);
    needAll(add, "example", form.example,
      { subject: "what it shows", keyIssue: "the units and time", position: "the main features" }, "clear all three fields");
  });
}

const webAddress = (value: string) => z.url({ protocol: /^https?$/ }).safeParse(value.trim()).success;

export function checkArticle(form: ArticleForm) {
  return collect(add => {
    if (!filled(form.title)) add("title", "Write the title of the article.");
    if (!filled(form.source.name)) add("source.name", "Write where the article is from.");
    if (!webAddress(form.source.url)) add("source.url", "Write the full link. It starts with https://");
    const terms = new Set(form.glossary.map(row => row.term.trim().toLowerCase()));
    if (!form.sections.some(row => filled(row.heading, row.text))) add("sections.0.heading", "Add one part or more.");
    form.sections.forEach((row, index) => {
      needAll(add, `sections.${index}`, row, { heading: "a heading", text: "the text" }, "clear this part");
      const missing = [...row.text.matchAll(/\{([^{}]+)\}/g)].map(match => match[1]!)
        .filter(word => !terms.has(word.trim().toLowerCase()) || word !== word.trim());
      if (missing.length) {
        add(`sections.${index}.text`, `"${missing[0]}" is not in the word list. Add it there, or remove the braces.`);
      }
    });
    form.glossary.forEach((row, index) => needAll(add, `glossary.${index}`, row,
      { term: "the word", partOfSpeech: "the part of speech", meaning: "the meaning", example: "an example" }, "clear this word"));
    form.ideas.forEach((row, index) => needAll(add, `ideas.${index}`, row,
      { title: "a short title", explanation: "the explanation", inEssay: "how to use it in an essay" }, "clear this idea"));
    checkGroups(add, form.phraseGroups);
  });
}

/** Pasted lines such as "phrase – meaning". Null when the text is not a list of pairs. */
export function parsePairs(text: string): { phrase: string; meaning: string }[] | null {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const split = /\t+|\s*=\s*|\s+[–—-]\s+|\s*[–—]\s*/;
  if (!lines.some(line => split.test(line)) || (lines.length < 2 && !text.includes("\t"))) return null;
  return lines.map(line => {
    const match = split.exec(line);
    return match
      ? { phrase: line.slice(0, match.index).trim(), meaning: line.slice(match.index + match[0].length).trim() }
      : { phrase: line, meaning: "" };
  });
}
