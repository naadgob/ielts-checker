"use client";

import { useState } from "react";
import type { SaveStatus as Status } from "@/lib/storage/autosave";
import { Button } from "../Button/Button";
import css from "./SaveStatus.module.css";

type Props = {
  status: Status;
  item: string;
  text: string;
  select: () => void;
};

export function SaveStatus({ status, item, text, select }: Props) {
  const [result, setResult] = useState("");

  if (status === "idle" || status === "saving") return null;
  if (status === "saved") return <p className={css.saved}>Saved</p>;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("Copied");
    } catch {
      select();
      setResult("Press Copy on your keyboard or phone.");
    }
  }

  return <div className={css.error}>
    <p role="alert">Not saved. Copy your {item} before you close this page.</p>
    <Button onClick={copy}>Copy {item}</Button>
    <p role="status">{result}</p>
  </div>;
}
