"use client";

import { useParams } from "next/navigation";
import type { SaveStatus as Status } from "@/lib/storage/autosave";
import { useSyncStatus } from "../DraftSync/DraftSync";
import { CopyText } from "../CopyText/CopyText";
import css from "./SaveStatus.module.css";

type Props = {
  status: Status;
  item: string;
  text: string;
  select?: () => void;
};

export function SaveStatus({ status, item, text, select }: Props) {
  const { questionId } = useParams<{ questionId: string }>();
  const sync = useSyncStatus("draft:" + questionId);
  const messages = {
    saved: "Saved",
    pending: "Saved here. Syncing…",
    offline: "Saved only on this device. Keep a copy until it syncs.",
    unauthorized: "Saved on this device. Open your personal link again to sync.",
    switched: "Saved on this device. Reload this page.",
  };
  if (status !== "error") return <p className={css.saved}>
    <span aria-hidden={status !== "saved"} className={status === "saved" ? undefined : css.reserve}>{messages[sync]}</span>
    {status === "saving" && <span>Saving…</span>}
  </p>;

  return <div className={css.error}>
    <p role="alert">Not saved. Copy your {item} before you close this page.</p>
    <CopyText text={text} label={"Copy " + item} fieldLabel={item} select={select} />
  </div>;
}
