"use client";

import { useState } from "react";
import { saveTaskAction } from "@/app/teacher/topics/actions";
import type { TaskForm } from "@/lib/content/form";
import { kindNames, questionText } from "@/lib/taskText";
import type { Task1, Task1Kind } from "@/types/content";
import { Editor, type Entry } from "./Editor";
import { Area, Fields, Line, Select } from "./Fields";
import { PictureFields } from "./PictureFields";
import css from "./ContentEditor.module.css";

export function TaskEditor({ entry, initial, drawing, students }: {
  entry?: Entry; initial: TaskForm; drawing?: Task1;
  /** How many students have work on this task. */
  students: number;
}) {
  const [form, setForm] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const set = (patch: Partial<TaskForm>) => setForm(current => ({ ...current, ...patch }));
  // The names students see above their three answers.
  const [subject, keyIssue, position] = questionText((form.kind || "line") as Task1Kind).fields;

  return <Editor kind="task" title={entry ? "Edit task" : "New task"} entry={entry} form={form} setForm={setForm}
    save={saveTaskAction} waiting={uploading ? "Wait: the picture is uploading." : undefined}
    openAtStart={["task", "picture"]} sections={[
      { id: "task", title: "Task", fields: ["name", "kind", "prompt"], content: <>
        {students > 0 && <p className={css.hidden}>
          {students === 1 ? "1 student has" : students + " students have"} work on this task. Fix small mistakes only. For a different picture, add a new task.
        </p>}
        <Line id="name" label="Name for the list" value={form.name} change={name => set({ name })} />
        <div className={css.area}>
          <Select id="kind" label="Type" empty="Choose the type" value={form.kind} options={Object.entries(kindNames)}
            change={kind => set({ kind })} />
          <p className={css.note}>Phrases and hints for students depend on the type.</p>
        </div>
        <Area id="prompt" label="Task text" rows={3} value={form.prompt} change={prompt => set({ prompt })}
          hint="Only the first part, such as: The chart shows … The site adds “Summarise the information…” itself." />
      </> },
      { id: "picture", title: "Picture", fields: ["pictures"], content:
        <PictureFields pictures={form.pictures} drawing={drawing} uploading={uploading} setUploading={setUploading}
          change={next => setForm(current => ({ ...current, pictures: next(current.pictures) }))} /> },
      { id: "example", title: "Example of analysis", fields: ["example"], content: <>
        <p className={css.note}>Students can open it in Question. Not needed: fill all three fields or none.</p>
        <Fields path="example" value={form.example} change={example => set({ example })} columns={[
          { key: "subject", label: subject.label, area: true, rows: 1 },
          { key: "keyIssue", label: keyIssue.label, area: true, rows: 1 },
          { key: "position", label: position.label, area: true, rows: 1 },
        ]} />
      </> },
    ]} />;
}
