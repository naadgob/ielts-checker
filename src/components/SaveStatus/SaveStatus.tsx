"use client";

import type { SaveStatus as Status } from "@/lib/storage/autosave";
import { CopyText } from "../CopyText/CopyText";
import css from "./SaveStatus.module.css";

type Props = {
  status: Status;
  item: string;
  text: string;
  select?: () => void;
};

export function SaveStatus({ status, item, text, select }: Props) {
  if (status === "idle" || status === "saving") return null;
  if (status === "saved") return <p className={css.saved}>Saved</p>;

  return <div className={css.error}>
    <p role="alert">Not saved. Copy your {item} before you close this page.</p>
    <CopyText text={text} label={"Copy " + item} fieldLabel={item} select={select} />
  </div>;
}
