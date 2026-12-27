"use client";

import { createContext, useContext, useState, type ClipboardEvent, type ReactNode } from "react";
import { hasRowText } from "@/lib/content/form";
import { Button } from "../Button/Button";
import { Input } from "../Input/Input";
import { TextField } from "../TextField/TextField";
import css from "./ContentEditor.module.css";

// The fields that both forms are made of. A field's id is its path in the form, as in the errors.

/** The message for each field that has one. */
export const Errors = createContext<Record<string, string>>({});

export type Paste = (event: ClipboardEvent<HTMLElement>) => void;
type FieldProps = {
  id: string; label: string; value: string; change: (value: string) => void; hint?: string; type?: string; onPaste?: Paste;
};

export function Line({ id, label, value, change, type, onPaste }: FieldProps) {
  const error = useContext(Errors)[id];
  return <Input id={id} label={label} value={value} type={type} autoComplete="off" error={error} onPaste={onPaste}
    onChange={event => change(event.target.value)} />;
}

export function Area({ id, label, value, change, hint, rows = 2 }: FieldProps & { rows?: number }) {
  const error = useContext(Errors)[id];
  return <div className={css.area}>
    <TextField id={id} label={label} hint={hint} value={value} rows={rows} aria-invalid={!!error}
      aria-describedby={[hint && id + "-hint", error && id + "-error"].filter(Boolean).join(" ") || undefined}
      onChange={event => change(event.target.value)} />
    {error && <p id={id + "-error"} className={css.error} role="alert">{error}</p>}
  </div>;
}

export function Select({ id, label, value, change, options, empty }: {
  id: string; label: string; value: string; change: (value: string) => void;
  options: readonly (readonly [string, string])[]; empty: string;
}) {
  const error = useContext(Errors)[id];
  return <div className={css.select}>
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} aria-invalid={!!error} aria-describedby={error ? id + "-error" : undefined}
      onChange={event => change(event.target.value)}>
      <option value="">{empty}</option>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
    {error && <p id={id + "-error"} className={css.error} role="alert">{error}</p>}
  </div>;
}

export type Column = { key: string; label: string; area?: boolean; rows?: number; hint?: string };

/** The text fields of one object. */
export function Fields<T extends object>({ path, value, change, columns, onPaste }: {
  path: string; value: T; change: (value: T) => void; columns: readonly Column[]; onPaste?: Paste;
}) {
  return columns.map(({ key, label, area, rows, hint }) => {
    const Field = area ? Area : Line;
    return <Field key={key} id={`${path}.${key}`} label={label} rows={rows} hint={hint}
      value={(value as Record<string, string>)[key] ?? ""} onPaste={onPaste}
      change={next => change({ ...value, [key]: next })} />;
  });
}

/** A list of rows that can grow and shrink. Every input is controlled, so the position is a good enough key. */
export function Rows<T>({ items, change, blank, name, add, children, ask, keepOne }: {
  items: T[]; change: (items: T[]) => void; blank: () => T; name: string; add: string;
  children: (item: T, set: (item: T) => void, index: number) => ReactNode;
  /** A question to answer before this row is removed. */
  ask?: (item: T) => string | undefined;
  keepOne?: boolean;
}) {
  const [asked, setAsked] = useState<{ index: number; text: string }>();
  const remove = (index: number) => {
    setAsked(undefined);
    change(keepOne && items.length === 1 ? [blank()] : items.filter((_, other) => other !== index));
  };
  return <>
    <ol className={css.rows}>
      {items.map((item, index) => {
        const title = `${name} ${index + 1}`;
        const question = asked?.index === index ? asked.text : undefined;
        const requestRemoval = () => {
          const text = ask?.(item) ?? (hasRowText(item) ? `This ${name.toLowerCase()} and its text will go away.` : undefined);
          if (text) setAsked({ index, text });
          else remove(index);
        };
        return <li key={index} aria-label={title}>
          <p className={css.rowName}>{title}</p>
          {children(item, next => change(items.map((other, at) => at === index ? next : other)), index)}
          {question ? <Question text={question} action={"Remove " + name.toLowerCase()}
            confirm={() => remove(index)} cancel={() => setAsked(undefined)} />
            : <button type="button" className={css.quiet} aria-label={"Remove " + title.toLowerCase()}
              onClick={requestRemoval}>Remove</button>}
        </li>;
      })}
    </ol>
    <Button onClick={() => {
      change([...items, blank()]);
      setAsked(undefined);
    }}>{add}</Button>
  </>;
}

/** A question in place, before something that is hard to take back. */
export function Question({ text, action, confirm, cancel }: {
  text: string; action: string; confirm: () => void; cancel: () => void;
}) {
  return <div className={css.ask} onKeyDown={event => { if (event.key === "Escape") cancel(); }}>
    <p role="alert">{text}</p>
    <Button onClick={confirm}>{action}</Button>
    <button type="button" className={css.quiet} autoFocus onClick={cancel}>Cancel</button>
  </div>;
}
