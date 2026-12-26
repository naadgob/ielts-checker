"use client";

import Link from "next/link";
import { practiceHref } from "@/lib/steps";
import type { PhraseGroup, Task1 } from "@/types/content";
import button from "../Button/Button.module.css";
import { PhraseGroups } from "../ReadingScreen/ReadingExtras";
import { StepBar } from "../StepBar/StepBar";
import { StepHeader } from "../StepHeader/StepHeader";
import { StepIntro } from "../StepIntro/StepIntro";
import { useSavedPhrases } from "../useSavedPhrases";
import { ChartFold, ChartPage } from "../Visual/ChartPage";
import css from "./PhrasesScreen.module.css";

export function PhrasesScreen({ task, groups }: { task: Task1; groups: PhraseGroup[] }) {
  const { phrases, saved, toggle, error } = useSavedPhrases(task.id);
  return <>
    <StepHeader topic={task.name} current="read" ids={{ topicId: task.id, questionId: task.id }} />
    <ChartPage chart={task} className={css.page}>
      <StepIntro title="Learn useful phrases">
        Look at the drawing, then save the phrases you want to use. They appear in the Write step.
      </StepIntro>
      <ChartFold chart={task} defaultOpen />
      <div className={css.groups}><PhraseGroups groups={groups} saved={saved} toggle={toggle} /></div>
      {error && <p className={css.error} role="alert">Not saved. Your browser storage is full or blocked.</p>}
      <StepBar status={phrases.length ? phrases.length + (phrases.length === 1 ? " phrase saved" : " phrases saved") : "No phrases saved yet"}>
        <Link href={practiceHref("question", task.id)} className={button.button + " " + button.primary}>Next: Question</Link>
      </StepBar>
    </ChartPage>
  </>;
}
