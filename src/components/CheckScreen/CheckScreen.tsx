"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { analyzeEssay } from "@/lib/essay";
import { findPhrase } from "@/lib/essay/phrases";
import { numberedIssues, splitEssay, type EssayPiece } from "@/lib/essay/pieces";
import { phraseKey } from "@/lib/content/reading";
import { buildReport } from "@/lib/plan/report";
import { practiceHref, type StepIds } from "@/lib/steps";
import type { IdeaPromptGroup, StructureInfo } from "@/types/content";
import { Button } from "../Button/Button";
import button from "../Button/Button.module.css";
import { CopyText } from "../CopyText/CopyText";
import { EssayLine, segments } from "../EssayLine/EssayLine";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { StepIntro } from "../StepIntro/StepIntro";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { useDraft } from "../useDraft";
import { useInlinePanel } from "../useInlinePanel";
import { useSavedPhrases } from "../useSavedPhrases";
import css from "./CheckScreen.module.css";

type Props = {
  topic: string; question: string; ids: StepIds; collocations: string[];
  structures: StructureInfo[]; promptGroups: IdeaPromptGroup[];
};

function groupPieces(pieces: EssayPiece[]) {
  const groups: EssayPiece[][] = [];
  for (const piece of pieces) {
    const last = groups.at(-1);
    if (piece.issue !== null && last?.[0]?.issue === piece.issue) last.push(piece);
    else groups.push([piece]);
  }
  return groups;
}

export function CheckScreen({ topic, question, ids, collocations, structures, promptGroups }: Props) {
  const { draft, change, flush } = useDraft(ids.questionId);
  const { phrases: saved } = useSavedPhrases(ids.topicId);
  const triggers = useRef(new Map<number, HTMLSpanElement>());
  const [wide, setWide] = useState(false);
  const { running, clock } = useTimer(draft?.timer, timer => {
    change(previous => ({ ...previous, timer }));
    flush();
  });

  useEffect(() => {
    const media = matchMedia("(min-width: 1100px)");
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const essay = draft?.essay ?? "";
  const phrases = useMemo(() => [...new Map([...collocations, ...saved].map(phrase => [phraseKey(phrase), phrase])).values()],
    [collocations, saved]);
  const analysis = useMemo(() => analyzeEssay({ essay, question, phrases }), [essay, question, phrases]);
  const issues = useMemo(() => numberedIssues(analysis.issues), [analysis]);
  const paragraphs = useMemo(() => splitEssay(essay, issues, saved.flatMap(phrase => {
    const range = findPhrase(essay, phrase);
    return range ? [range] : [];
  })), [essay, issues, saved]);
  const used = new Set(analysis.usedPhrases.map(phraseKey));
  const savedKeys = new Set(saved.map(phraseKey));
  const unused = saved.filter(phrase => !used.has(phraseKey(phrase)));
  const issueCount = issues.length;
  const issuesLabel = (count: number) => count + (count === 1 ? " thing to look at" : " things to look at");
  const { selected, setActive, panel, heading, close } = useInlinePanel<number>(
    wide && issueCount > 0 ? { value: 1, trigger: () => triggers.current.get(1) } : undefined,
  );
  const issue = selected === undefined ? undefined : issues[selected - 1];
  const write = practiceHref("write", ids.questionId);

  function openIssue(number: number, trigger: HTMLElement, scroll = false) {
    const fragment = triggers.current.get(number);
    if (scroll) fragment?.scrollIntoView({ block: "center" });
    // The panel must stay clear of the fragment, not of the button that opened it.
    setActive({ value: number, trigger: fragment ?? trigger });
  }

  const parts = segments(paragraphs).map((part, index) => {
    const paragraph = paragraphs[index];
    if (!paragraph) return part;
    const locations = issues.filter(issue => issue.start >= paragraph.start && issue.start < paragraph.end);
    const ticks = locations.map(issue => part.fill * (issue.start - paragraph.start) / (paragraph.end - paragraph.start));
    return { ...part, detail: part.detail + (ticks.length ? ", " + issuesLabel(ticks.length) : ""), ticks };
  });

  function jump(index: number) {
    const paragraph = document.getElementById("essay-paragraph-" + Math.min(index, paragraphs.length - 1));
    paragraph?.scrollIntoView({ block: "start" });
    paragraph?.focus({ preventScroll: true });
  }

  return <>
    <StepHeader topic={topic} current="check" ids={ids} clock={running ? clock : undefined} onNavigate={flush}>
      {paragraphs.length > 0 && <EssayLine parts={parts} total={analysis.wordCount + " / 250"}
        mobileStatus={issuesLabel(issueCount)} jump={jump} />}
    </StepHeader>
    <main className={css.layout} data-open={Boolean(issue)} aria-busy={!draft}>
      <div className={css.main}>
        <StepIntro title="Check your grammar and vocabulary">
          Try to use each structure at least once. This check looks for patterns, so it can miss some sentences: read your work again yourself.
        </StepIntro>
        <div className={css.question}><QuestionPanel prompt={question} fold /></div>
        {draft && (!essay.trim() ? <>
          <p className={css.empty}>Write your essay first, then come back here.</p>
          <Link className={button.button + " " + button.primary + " " + css.next} href={write} onNavigate={flush}>Go to Write</Link>
        </> : <>
          {analysis.wordCount < 250 && <p className={css.words}>You have {analysis.wordCount} words. Aim for at least 250.</p>}
          <div className={css.essay}>
            {issueCount ? <div className={css.summary}>
              <p>{issuesLabel(issueCount)}. Press a number in the text.</p>
              <button type="button" className={css.first} onClick={event => openIssue(1, event.currentTarget, true)}>
                Show the first
              </button>
            </div> : <p className={css.summary}>No common mistakes found. The check covers only frequent ones, so read your essay once more.</p>}
            {paragraphs.map(({ label, slot, pieces }, index) =>
              <section key={index} id={"essay-paragraph-" + index} className={css.paragraph} tabIndex={-1}>
                <h3><mark data-slot={slot}>{label}</mark></h3>
                <p>{groupPieces(pieces).map(group => {
                  const { start, issue: number } = group[0]!;
                  const content = group.map(piece => piece.phrase
                    ? <mark className={css.phrase} key={piece.start}>{essay.slice(piece.start, piece.end)}</mark>
                    : <Fragment key={piece.start}>{essay.slice(piece.start, piece.end)}</Fragment>);
                  if (number === null) return <Fragment key={start}>{content}</Fragment>;
                  const text = essay.slice(start, group.at(-1)!.end);
                  return <span key={start} role="button" tabIndex={0} className={css.issue}
                    ref={element => {
                      if (element) triggers.current.set(number, element);
                      else triggers.current.delete(number);
                    }}
                    aria-label={"Issue " + number + ": " + text} aria-expanded={selected === number}
                    onClick={event => openIssue(number, event.currentTarget)}
                    onKeyDown={event => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openIssue(number, event.currentTarget);
                      }
                    }}>{content}<sup aria-hidden>{number}</sup></span>;
                })}</p>
              </section>)}
          </div>
          <section className={css.section}>
            <h2>Sentence structures</h2>
            <ul className={css.structures}>{structures.map(structure => {
              const found = analysis.structures[structure.id];
              return <li key={structure.id}>
                <div className={css.name}><h3>{structure.name}</h3><span>{found.length ? found.length + " found" : "Not yet"}</span></div>
                <p>{structure.description}</p><p className={css.example}>For example: {structure.example}</p>
                {found.length > 0 && <p className={css.quotes}>In your essay:</p>}
                {found.slice(0, 2).map(range => <blockquote key={range.start}>{essay.slice(range.start, range.end)}</blockquote>)}
                {found.length > 2 && <details>
                  <summary>{found.length - 2} more</summary>
                  {found.slice(2).map(range => <blockquote key={range.start}>{essay.slice(range.start, range.end)}</blockquote>)}
                </details>}
              </li>;
            })}</ul>
          </section>
          <section className={css.section}>
            <h2>Topic vocabulary</h2>
            {analysis.usedPhrases.length ? <>
              <h3>You used</h3>
              <ul>{analysis.usedPhrases.map(phrase => <li key={phrase}>
                {savedKeys.has(phraseKey(phrase)) ? <mark className={css.phrase}>{phrase}</mark> : phrase}
              </li>)}</ul>
            </> : <p>None of the topic phrases yet. Try to add two or three.</p>}
            {unused.length > 0 && <>
              <h3>Saved, but not used yet</h3>
              <ul>{unused.map(phrase => <li key={phrase}>{phrase}</li>)}</ul>
            </>}
          </section>
          <section className={css.section}>
            <h2>Words you repeat</h2>
            <p>Repeating keywords from the question is fine. Look for other words you could change.</p>
            {analysis.repeatedWords.length ? <ul>{analysis.repeatedWords.map(({ word, count, fromQuestion }) =>
              <li key={word}>{word}, {count} times{fromQuestion && " (keyword, fine)"}</li>)}</ul>
              : <p>No word appears three times or more.</p>}
          </section>
          <section className={css.section}>
            <h2>Send it to your teacher</h2>
            <p>Your work is saved only in this browser. Copy it and paste it into a message.</p>
            <CopyText primary label="Copy my plan and essay" fieldLabel="Plan and essay" copied="Copied. Paste it into a message."
              text={buildReport({ topicName: topic, question, draft, promptGroups })} />
          </section>
        </>)}
      </div>
      {issue && selected !== undefined && <aside className={css.panel} ref={panel} aria-label="Issue details">
        <div className={css.panelTop}>
          <h2 ref={heading} tabIndex={-1}>{selected} of {issueCount}</h2>
          <button type="button" onClick={close}>Close</button>
        </div>
        <p className={css.quote}>{essay.slice(issue.start, issue.end)}</p>
        <p>{issue.message}</p>
        <Link href={write + "?at=" + issue.start + "&to=" + issue.end} onNavigate={flush}>Fix it in Write</Link>
        <div className={css.actions}>
          <Button disabled={selected === 1} onClick={() => {
            const trigger = triggers.current.get(selected - 1);
            if (trigger) openIssue(selected - 1, trigger, true);
          }}>Previous</Button>
          <Button disabled={selected === issueCount} onClick={() => {
            const trigger = triggers.current.get(selected + 1);
            if (trigger) openIssue(selected + 1, trigger, true);
          }}>Next</Button>
        </div>
      </aside>}
    </main>
  </>;
}
