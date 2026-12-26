"use client";

import { useState, type ReactNode } from "react";
import css from "./QuestionPanel.module.css";

type Props = { prompt: string; caption?: string; fold?: boolean; children?: ReactNode };

export function QuestionPanel({ prompt, caption = "Question", fold, children }: Props) {
  const [folded, setFolded] = useState(fold ?? false);

  return <div className={css.panel} data-folded={folded}>
    <p className={css.caption}>{caption}</p>
    <div className={css.row}>
      <p className={folded ? css.prompt + " " + css.folded : css.prompt}>{prompt}</p>
      {fold !== undefined && <button type="button" className={css.toggle} aria-expanded={!folded}
        aria-label={(folded ? "Show" : "Hide") + " the question"} onClick={() => setFolded(!folded)}>
        {folded ? "Show" : "Hide"}
      </button>}
    </div>
    {children}
  </div>;
}
