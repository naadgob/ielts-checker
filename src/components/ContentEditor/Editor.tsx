"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { setHiddenAction, undoChangesAction } from "@/app/teacher/topics/actions";
import type { FieldError } from "@/lib/content/form";
import type { Kind, SaveResult } from "@/server/content";
import { Band } from "../Band/Band";
import { Button } from "../Button/Button";
import { Fold } from "../Fold/Fold";
import { StepBar } from "../StepBar/StepBar";
import { Errors, Question } from "./Fields";
import css from "./ContentEditor.module.css";

export type Entry = { id: string; version: number; hidden: boolean; changed: boolean; fromFile: boolean };
export type Section = {
  id: string; title: string; note?: string;
  /** Beginnings of the field names inside it. */
  fields: string[];
  content: ReactNode;
};

const inside = (field: string, section: Section) => section.fields.some(name => field === name || field.startsWith(name + "."));

export function Editor<F>({ kind, title, entry, form, setForm, save, sections, openAtStart, waiting }: {
  kind: Kind; title: string; entry?: Entry; form: F; setForm: (form: F) => void;
  save: (id: string | null, version: number, form: F) => Promise<SaveResult<F>>;
  sections: Section[]; openAtStart: string[];
  /** Why Save must wait, such as a running upload. */
  waiting?: string;
}) {
  const [id, setId] = useState(entry?.id ?? null);
  const [version, setVersion] = useState(entry?.version ?? 0);
  const [saved, setSaved] = useState(() => JSON.stringify(form));
  const [hidden, setHidden] = useState(!!entry?.hidden);
  const [changed, setChanged] = useState(!!entry?.fromFile && entry.changed);
  const [open, setOpen] = useState(() => new Set(openAtStart));
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [asking, setAsking] = useState<"hide" | "undo">();
  const busy = useRef(false);
  const leaving = useRef(false);
  const dirty = JSON.stringify(form) !== saved;

  // Links on these screens load a whole page, so the browser's own question covers them too.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { if (!leaving.current) event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      unstable_rethrow(failure);
      setError("Something went wrong. Your text is still here. Try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function show(problems: FieldError[]) {
    const first = problems[0]!.field;
    const section = sections.find(item => inside(first, item));
    flushSync(() => {
      // The fields must be usable again before one of them takes the focus.
      setPending(false);
      setErrors(problems);
      if (section) setOpen(current => new Set([...current, section.id]));
    });
    const field = document.getElementById(first);
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  }

  const submit = () => waiting ? Promise.resolve() : run(async () => {
    const result = await save(id, version, form);
    if (!result.ok) {
      if (result.fields) show(result.fields);
      else {
        setErrors([]);
        setError(result.error);
      }
      return;
    }
    setErrors([]);
    setForm(result.form);
    setSaved(JSON.stringify(result.form));
    setVersion(result.version);
    if (entry?.fromFile) setChanged(true);
    // The same page under its own address, without loading it again.
    if (id === null) window.history.replaceState(null, "", location.pathname.replace(/new$/, result.id));
    setId(result.id);
  });

  const hide = (next: boolean) => run(async () => {
    const result = await setHiddenAction(kind, id!, next);
    if (!result.ok) return setError(result.error);
    setHidden(next);
    setAsking(undefined);
  });

  const undo = () => run(async () => {
    const result = await undoChangesAction(kind, id!, version);
    setAsking(undefined);
    if (!result.ok) return setError(result.error);
    leaving.current = true;
    location.reload();
  });

  const messages = Object.fromEntries(errors.map(item => [item.field, item.message]));

  const [list, listName] = kind === "task" ? ["/teacher/topics?task=1", "All tasks"] : ["/teacher/topics", "All topics"];

  return <Errors value={messages}>
    <Band title={title}>
      <a className={css.back} href={list}>{listName}</a>
    </Band>
    <main className={css.page}>
      <form className={css.form} noValidate onSubmit={event => {
        event.preventDefault();
        void submit();
      }}>
        {hidden && <p className={css.hidden} role="status">Hidden. Students do not see this {kind}.</p>}
        {/* Nothing can be typed while the answer is on its way: it would be lost. */}
        <div inert={pending}>
          {sections.map(section => {
            const count = errors.filter(item => inside(item.field, section)).length;
            return <Fold key={section.id} id={section.id} title={section.title}
              note={count ? <span className={css.error}>{count} to fix</span>
                : section.note && <span className={css.note}>{section.note}</span>}
              open={open.has(section.id)} onToggle={() => setOpen(current => {
                const next = new Set(current);
                if (!next.delete(section.id)) next.add(section.id);
                return next;
              })}>
              <div className={css.fields}>{section.content}</div>
            </Fold>;
          })}
        </div>
        {(error || errors.length > 0) && <p role="alert" className={css.problem}>
          {error || "Not saved. Check the marked fields."}
        </p>}
        <StepBar live status={waiting ?? (pending ? "Saving…" : dirty || id === null ? "Not saved yet" : "Saved")}>
          <Button type="submit" primary aria-disabled={pending || !!waiting}>Save</Button>
        </StepBar>
      </form>

      {id !== null && <div className={css.end}>
        {asking === "hide" ? <Question text={`Students will not see this ${kind}. Their work stays.`} action={"Hide " + kind}
          confirm={() => void hide(true)} cancel={() => setAsking(undefined)} />
          : asking === "undo" ? <Question action="Undo all my changes"
            text={`This ${kind} will be as it was at the start. All your changes to it go away.`}
            confirm={() => void undo()} cancel={() => setAsking(undefined)} />
            : <>
              {hidden ? <Button onClick={() => void hide(false)}>Restore {kind}</Button>
                : <button type="button" className={css.quiet} onClick={() => setAsking("hide")}>Hide {kind}</button>}
              {changed && <button type="button" className={css.quiet} onClick={() => setAsking("undo")}>Undo all my changes</button>}
            </>}
      </div>}
    </main>
  </Errors>;
}
