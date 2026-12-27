"use client";

import { useState } from "react";
import { saveArticleAction } from "@/app/teacher/topics/actions";
import type { ArticleForm } from "@/lib/content/form";
import { Editor, type Entry } from "./Editor";
import { Fields, Line, Rows } from "./Fields";
import { Groups } from "./Groups";
import css from "./ContentEditor.module.css";

const blankSection = () => ({ heading: "", text: "" });
const blankWord = () => ({ term: "", partOfSpeech: "", meaning: "", example: "" });
const blankIdea = () => ({ title: "", explanation: "", inEssay: "" });

export function ArticleEditor({ entry, initial }: { entry?: Entry; initial: ArticleForm }) {
  const [form, setForm] = useState(initial);
  const set = (patch: Partial<ArticleForm>) => setForm(current => ({ ...current, ...patch }));
  const count = (number: number) => number ? String(number) : undefined;

  return <Editor kind="article" title={entry ? "Edit article" : "New article"} entry={entry} form={form} setForm={setForm}
    save={saveArticleAction} openAtStart={["article", "parts"]} sections={[
      { id: "article", title: "Article", fields: ["title", "source"], content: <>
        <Line id="title" label="Title" value={form.title} change={title => set({ title })} />
        <Line id="source.name" label="Where it is from" value={form.source.name} change={name => set({ source: { ...form.source, name } })} />
        <Line id="source.url" label="Link to the original" type="url" value={form.source.url}
          change={url => set({ source: { ...form.source, url } })} />
      </> },
      { id: "parts", title: "Text", note: count(form.sections.length), fields: ["sections"], content: <>
        <Rows items={form.sections} change={sections => set({ sections })} blank={blankSection} name="Part" add="Add part" keepOne>
          {(row, change, index) => <Fields path={`sections.${index}`} value={row} change={change} columns={[
            { key: "heading", label: "Heading" },
            { key: "text", label: "Text", area: true, rows: 6,
              hint: "Put a word in {braces} to explain it. Add the same word to the word list." },
          ]} />}
        </Rows>
      </> },
      { id: "words", title: "Word list", note: count(form.glossary.filter(row => row.term).length), fields: ["glossary"], content:
        <Rows items={form.glossary} change={glossary => set({ glossary })} blank={blankWord} name="Word" add="Add word">
          {(row, change, index) => <Fields path={`glossary.${index}`} value={row} change={change} columns={[
            { key: "term", label: "Word or phrase" },
            { key: "partOfSpeech", label: "Part of speech, such as: noun" },
            { key: "meaning", label: "Meaning" },
            { key: "example", label: "Example sentence", area: true, rows: 1 },
          ]} />}
        </Rows> },
      { id: "ideas", title: "Ideas", note: count(form.ideas.length), fields: ["ideas"], content: <>
        <p className={css.note}>Main ideas of the article. Not needed.</p>
        <Rows items={form.ideas} change={ideas => set({ ideas })} blank={blankIdea} name="Idea" add="Add idea">
          {(row, change, index) => <Fields path={`ideas.${index}`} value={row} change={change} columns={[
            { key: "title", label: "Short title" },
            { key: "explanation", label: "Explanation", area: true },
            { key: "inEssay", label: "How to say it in an essay", area: true },
          ]} />}
        </Rows>
      </> },
      { id: "groups", title: "Useful phrases by meaning", note: count(form.phraseGroups.length), fields: ["phraseGroups"],
        content: <Groups groups={form.phraseGroups} change={phraseGroups => set({ phraseGroups })} /> },
    ]} />;
}
