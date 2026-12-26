"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { SaveStatus as Status } from "@/lib/storage/autosave";
import { Button } from "../Button/Button";
import css from "./SaveStatus.module.css";

type Props = {
  status: Status;
  item: string;
  text: string;
  select?: () => void;
};

export function SaveStatus({ status, item, text, select }: Props) {
  const [result, setResult] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const fallback = result === "Press Copy on your keyboard or phone.";
  useLayoutEffect(() => {
    if (fallback && !select) {
      field.current?.focus({ preventScroll: true });
      field.current?.select();
    }
  }, [fallback, select]);

  if (status === "idle" || status === "saving") return null;
  if (status === "saved") return <p className={css.saved}>Saved</p>;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("Copied");
    } catch {
      select?.();
      field.current?.select();
      setResult("Press Copy on your keyboard or phone.");
    }
  }

  return <div className={css.error}>
    <p role="alert">Not saved. Copy your {item} before you close this page.</p>
    <Button onClick={copy}>Copy {item}</Button>
    <p role="status">{result}</p>
    {fallback && !select && <textarea ref={field} value={text} readOnly aria-label={item} rows={4} />}
  </div>;
}
