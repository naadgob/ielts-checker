"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeEssay } from "@/lib/essay";
import { findPhrase } from "@/lib/essay/phrases";
import { numberedIssues, splitEssay } from "@/lib/essay/pieces";
import { phraseKey } from "@/lib/content/reading";
import { requestReview, reviewErrorMessages } from "@/lib/review/client";
import { getReview, saveReview } from "@/lib/storage";
import { buildReport } from "@/lib/plan/report";
import { practiceHref, type StepIds } from "@/lib/steps";
import type { IdeaPromptGroup, StructureInfo } from "@/types/content";
import { Button } from "../Button/Button";
import button from "../Button/Button.module.css";
import { CopyText } from "../CopyText/CopyText";
import { EssayLine, segments } from "../EssayLine/EssayLine";
import { EssayIssueActions, EssayIssues, jumpToParagraph, useEssayIssues } from "../EssayIssues/EssayIssues";
import shared from "../EssayIssues/EssayIssues.module.css";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { StepIntro } from "../StepIntro/StepIntro";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { useDraft } from "../useDraft";
import { useSavedPhrases } from "../useSavedPhrases";
import css from "./CheckScreen.module.css";

type Props = {
  topic: string; question: string; ids: StepIds; collocations: string[];
  structures: StructureInfo[]; promptGroups: IdeaPromptGroup[];
};

export function CheckScreen({ topic, question, ids, collocations, structures, promptGroups }: Props) {
  const { draft, change, flush } = useDraft(ids.questionId);
  const { phrases: saved } = useSavedPhrases(ids.topicId);
  const router = useRouter();
  const request = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [hasResult, setHasResult] = useState(false);
  const { running, clock } = useTimer(draft?.timer, timer => {
    change(previous => ({ ...previous, timer }));
    flush();
  });

  useEffect(() => {
    setHasResult(Boolean(getReview(ids.questionId)));
    const cancel = () => request.current?.abort();
    window.addEventListener("pagehide", cancel);
    return () => {
      cancel();
      request.current = null;
      window.removeEventListener("pagehide", cancel);
    };
  }, [ids.questionId]);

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
  const controls = useEssayIssues(issueCount);
  const { selected, openIssue, panel, heading, close } = controls;
  const issue = selected === undefined ? undefined : issues[selected - 1];
  const write = practiceHref("write", ids.questionId);
  const result = practiceHref("check", ids.questionId).replace(/\/check$/, "/result");

  function leaveCheck() {
    request.current?.abort();
    flush();
  }

  async function submitReview() {
    if (request.current) return;
    flush();
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError("");
    const response = await requestReview({ questionId: ids.questionId, essay }, controller.signal);
    if (request.current !== controller) return;
    if (!controller.signal.aborted) {
      if (!response.ok) {
        setError(reviewErrorMessages[response.reason]);
      } else if (!saveReview(response.review).ok) {
        setError("Your browser could not save the result. Free some space and try again.");
      } else {
        setHasResult(true);
        router.push(result);
        return;
      }
    }
    request.current = null;
    setPending(false);
  }

  const parts = segments(paragraphs).map((part, index) => {
    const paragraph = paragraphs[index];
    if (!paragraph) return part;
    const locations = issues.filter(issue => issue.start >= paragraph.start && issue.start < paragraph.end);
    const ticks = locations.map(issue => part.fill * (issue.start - paragraph.start) / (paragraph.end - paragraph.start));
    return { ...part, detail: part.detail + (ticks.length ? ", " + issuesLabel(ticks.length) : ""), ticks };
  });

  return <>
    <StepHeader topic={topic} current="check" ids={ids} clock={running ? clock : undefined} onNavigate={leaveCheck}>
      {paragraphs.length > 0 && <EssayLine parts={parts} total={analysis.wordCount + " / 250"}
        mobileStatus={issuesLabel(issueCount)} jump={index => jumpToParagraph(Math.min(index, paragraphs.length - 1))} />}
    </StepHeader>
    <main className={shared.layout} data-open={Boolean(issue)} aria-busy={!draft}>
      <div className={shared.main}>
        <StepIntro title="Check your grammar and vocabulary">
          Try to use each structure at least once. This check looks for patterns, so it can miss some sentences: read your work again yourself.
        </StepIntro>
        <div className={css.question}><QuestionPanel prompt={question} fold /></div>
        {draft && (!essay.trim() ? <>
          <p className={css.empty}>Write your essay first, then come back here.</p>
          <Link className={button.button + " " + button.primary + " " + css.next} href={write} onNavigate={leaveCheck}>Go to Write</Link>
        </> : <>
          {analysis.wordCount < 250 && <p className={css.words}>You have {analysis.wordCount} words. Aim for at least 250.</p>}
          <div className={css.essay}>
            {issueCount ? <div className={shared.summary}>
              <p>{issuesLabel(issueCount)}. Press a number in the text.</p>
              <button type="button" className={shared.first} onClick={event => openIssue(1, event.currentTarget, true)}>
                Show the first
              </button>
            </div> : <p className={shared.summary}>No common mistakes found. The check covers only frequent ones, so read your essay once more.</p>}
            <EssayIssues essay={essay} paragraphs={paragraphs} controls={controls} />
          </div>
          <section className={css.section}>
            <h2>Get your band score</h2>
            <p>See an estimated band and what to improve first.</p>
            <p className={css.reviewHint}>Real checks are not ready yet. You will see an example.</p>
            <Button primary disabled={pending} onClick={submitReview}>Get my band score</Button>
            {pending && <p role="status">Reading your essay…</p>}
            {error && <p role="alert" className={css.reviewError}>{error}</p>}
            {hasResult && <p><Link className={css.lastResult} href={result} onNavigate={leaveCheck}>See my last result</Link></p>}
          </section>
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
                {savedKeys.has(phraseKey(phrase)) ? <mark className={shared.phrase}>{phrase}</mark> : phrase}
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
            <CopyText label="Copy my plan and essay" fieldLabel="Plan and essay" copied="Copied. Paste it into a message."
              text={buildReport({ topicName: topic, question, draft, promptGroups })} />
          </section>
        </>)}
      </div>
      {issue && selected !== undefined && <aside className={shared.panel} ref={panel} aria-label="Issue details">
        <div className={shared.panelTop}>
          <h2 ref={heading} tabIndex={-1}>{selected} of {issueCount}</h2>
          <button type="button" onClick={close}>Close</button>
        </div>
        <p className={shared.quote}>{essay.slice(issue.start, issue.end)}</p>
        <p>{issue.message}</p>
        <Link href={write + "?at=" + issue.start + "&to=" + issue.end} onNavigate={leaveCheck}>Fix it in Write</Link>
        <EssayIssueActions controls={controls} count={issueCount} />
      </aside>}
    </main>
  </>;
}
