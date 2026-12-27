"use client";

import { useState } from "react";
import { saveTopicAction } from "@/app/teacher/topics/actions";
import { blankQuestion, parsePairs, type TopicForm } from "@/lib/content/form";
import type { QuestionType } from "@/types/content";
import { Editor, type Entry } from "./Editor";
import { Area, Fields, Line, Rows, Select, type Paste } from "./Fields";
import { Groups } from "./Groups";
import css from "./ContentEditor.module.css";

const typeNames: Record<QuestionType, string> = {
  opinion: "Agree or disagree",
  discussion: "Discuss both views",
  advantages: "Advantages and disadvantages",
  development: "Positive or negative",
  "problem-solution": "Causes, problems, solutions",
  "two-part": "Two questions",
};
// Not a name a category would have.
const newCategory = "+new";

const blankPair = () => ({ phrase: "", meaning: "" });

export function TopicEditor({ entry, initial, categories, articles, use }: {
  entry?: Entry; initial: TopicForm; categories: string[];
  articles: { id: string; title: string; hidden: boolean }[];
  /** How many students have work on each question. */
  use: Record<string, number>;
}) {
  const [form, setForm] = useState(initial);
  const [own, setOwn] = useState(false);
  const set = (patch: Partial<TopicForm>) => setForm(current => ({ ...current, ...patch }));
  const typed = own || (!!form.category && !categories.includes(form.category));

  /** Several pasted lines of "phrase – meaning" take a row each. */
  const paste = (index: number): Paste => event => {
    const pairs = parsePairs(event.clipboardData.getData("text"));
    if (!pairs) return;
    event.preventDefault();
    const row = form.collocations[index]!;
    const keep = row.phrase.trim() || row.meaning.trim() ? index + 1 : index;
    set({ collocations: [...form.collocations.slice(0, keep), ...pairs, ...form.collocations.slice(index + 1)] });
  };
  const count = (number: number) => number ? String(number) : undefined;

  return <Editor kind="topic" title={entry ? "Edit topic" : "New topic"} entry={entry} form={form} setForm={setForm}
    save={saveTopicAction} openAtStart={["topic", "questions"]} sections={[
      { id: "topic", title: "Topic", fields: ["name", "category"], content: <>
        <Line id="name" label="Name of the topic" value={form.name} change={name => set({ name })} />
        <Select id={typed ? "category-list" : "category"} label="Category" empty="Choose a category"
          value={typed ? newCategory : form.category}
          options={[...categories.map(name => [name, name] as const), [newCategory, "New category"]]}
          change={value => {
            setOwn(value === newCategory);
            set({ category: value === newCategory ? "" : value });
          }} />
        {typed && <Line id="category" label="Name of the new category" value={form.category} change={category => set({ category })} />}
      </> },
      { id: "questions", title: "Questions", note: count(form.questions.length), fields: ["questions"], content:
        <Rows items={form.questions} change={questions => set({ questions })} blank={blankQuestion} name="Question" add="Add question" keepOne
          ask={question => {
            const students = use[question.id];
            return students ? `${students === 1 ? "1 student has" : students + " students have"} work on this question. You will still see it, they will not.` : undefined;
          }}>
          {(question, change, index) => {
            const students = use[question.id] ?? 0;
            return <>
              <Area id={`questions.${index}.prompt`} label="Question" value={question.prompt}
                hint={students > 0
                  ? `${students === 1 ? "1 student has" : students + " students have"} work on this question. Fix typos only. For a different question, press Add question.`
                  : undefined}
                change={prompt => change({ ...question, prompt })} />
              <Select id={`questions.${index}.type`} label="Type" empty="Choose the type" value={question.type}
                options={Object.entries(typeNames)} change={type => change({ ...question, type })} />
              <details className={css.more} open={Object.values(question.example).some(Boolean) || undefined}>
                <summary>Example of analysis (not needed)</summary>
                <div className={css.fields}>
                  <Fields path={`questions.${index}.example`} value={question.example}
                    change={example => change({ ...question, example })} columns={[
                      { key: "subject", label: "General topic" },
                      { key: "keyIssue", label: "Key issue", area: true, rows: 1 },
                      { key: "position", label: "One possible position", area: true, rows: 1 },
                    ]} />
                </div>
              </details>
            </>;
          }}
        </Rows> },
      { id: "reading", title: "Reading text", fields: ["title", "source", "text", "articleIds"], content: <>
        <Line id="title" label="Title of the text" value={form.title} change={title => set({ title })} />
        <Line id="source" label="Where it is from (not needed)" value={form.source} change={source => set({ source })} />
        <Area id="text" label="Text" hint="Leave an empty line between paragraphs." rows={8} value={form.text}
          change={text => set({ text })} />
        {articles.length > 0 && <fieldset className={css.checks}>
          <legend>Articles to read with this topic</legend>
          {articles.map(article => <label key={article.id}>
            <input type="checkbox" checked={form.articleIds.includes(article.id)}
              onChange={event => set({ articleIds: event.target.checked
                ? [...form.articleIds, article.id] : form.articleIds.filter(id => id !== article.id) })} />
            <span>{article.title}{article.hidden && " (hidden)"}</span>
          </label>)}
        </fieldset>}
      </> },
      { id: "phrases", title: "Phrases", note: count(form.collocations.filter(row => row.phrase).length), fields: ["collocations"], content: <>
        <p className={css.note}>You can paste many lines at once, such as: die out – disappear</p>
        <Rows items={form.collocations} change={collocations => set({ collocations })} blank={blankPair} name="Phrase" add="Add phrase">
          {(row, change, index) => <div className={css.pair}>
            <Fields path={`collocations.${index}`} value={row} change={change} onPaste={paste(index)}
              columns={[{ key: "phrase", label: "Phrase" }, { key: "meaning", label: "Meaning" }]} />
          </div>}
        </Rows>
      </> },
      { id: "groups", title: "Useful phrases by meaning", note: count(form.phraseGroups.length), fields: ["phraseGroups"],
        content: <Groups groups={form.phraseGroups} change={phraseGroups => set({ phraseGroups })} /> },
      { id: "ideas", title: "Ideas", note: count([...form.ideas.first.points, ...form.ideas.second.points].filter(Boolean).length),
        fields: ["ideas"], content: <>
          {(["first", "second"] as const).map((key, number) => {
            const side = form.ideas[key];
            const change = (patch: Partial<typeof side>) => set({ ideas: { ...form.ideas, [key]: { ...side, ...patch } } });
            return <fieldset key={key} className={css.side}>
              <legend>{number ? "Second side" : "First side"}</legend>
              <Line id={`ideas.${key}.label`} label={number ? "Name, such as: Reasons against" : "Name, such as: Reasons for"}
                value={side.label} change={label => change({ label })} />
              <Rows items={side.points} change={points => change({ points })} blank={() => ""} name="Idea" add="Add idea">
                {(point, setPoint, index) => <Area id={`ideas.${key}.points.${index}`} label="Idea" rows={1} value={point} change={setPoint} />}
              </Rows>
            </fieldset>;
          })}
        </> },
      { id: "model", title: "Model paragraph", fields: ["modelParagraph"], content: <>
        <p className={css.note}>Students can open it in Plan. Fill all four fields or none.</p>
        <Fields path="modelParagraph" value={form.modelParagraph} change={modelParagraph => set({ modelParagraph })} columns={[
          { key: "topicSentence", label: "Topic sentence", area: true },
          { key: "explanation", label: "Explain", area: true },
          { key: "example", label: "Example", area: true },
          { key: "link", label: "Link back", area: true },
        ]} />
      </> },
    ]} />;
}
