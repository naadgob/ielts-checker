"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { analyzeEssay, firstMissingStructure } from "@/lib/essay";
import { findPhrase } from "@/lib/essay/phrases";
import { numberedIssues, splitEssay } from "@/lib/essay/pieces";
import { task1Checks } from "@/lib/essay/task1";
import { shapes } from "@/lib/plan/shape";
import { taskOf } from "@/lib/tasks";
import { phraseKey } from "@/lib/content/reading";
import { requestReview, reviewErrorMessages } from "@/lib/review/client";
import { newAttempt } from "@/lib/storage/new-attempt";
import { getReview, saveReview } from "@/lib/storage";
import { buildReport } from "@/lib/plan/report";
import { practiceHref, resultHref, type StepIds } from "@/lib/steps";
import type { IdeaPromptGroup, StructureInfo, QuestionType, Task1 } from "@/types/content";
import { Button } from "../Button/Button";
import button from "../Button/Button.module.css";
import { CopyText } from "../CopyText/CopyText";
import { EssayLine, segments } from "../EssayLine/EssayLine";
import { Fold } from "../Fold/Fold";
import { EssayIssueActions, EssayIssues, jumpToParagraph, useEssayIssues } from "../EssayIssues/EssayIssues";
import shared from "../EssayIssues/EssayIssues.module.css";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { StepBar } from "../StepBar/StepBar";
import { TabPanel, Tabs } from "../Tabs/Tabs";
import { StepIntro } from "../StepIntro/StepIntro";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { useDraft } from "../useDraft";
import { useSavedPhrases } from "../useSavedPhrases";
import { ChartFold } from "../Visual/ChartPage";
import type { Submission } from "@/types/submission";
import { SubmitEssay } from "./SubmitEssay";
import css from "./CheckScreen.module.css";

type Props = {
  topic: string; question: string; type?: QuestionType; ids: StepIds; collocations: string[];
  structures: StructureInfo[]; promptGroups: IdeaPromptGroup[]; ai: boolean;
  submission: Submission | null; promptVersion: string;
  /** The Task 1 drawing. */
  chart?: Task1;
};

export function CheckScreen({ topic, question, type, ids, collocations, structures, promptGroups, ai, chart, submission, promptVersion }: Props) {
  const task = taskOf(ids.questionId);
  const { words } = shapes[task];
  const { draft, change, changeAndSave, flush } = useDraft(ids.questionId);
  const { phrases: saved } = useSavedPhrases(ids.topicId);
  const router = useRouter();
  const request = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [hasResult, setHasResult] = useState(false);
  const [tab, setTab] = useState<"mistakes" | "sentences" | "words">("mistakes");
  const [chosen, setChosen] = useState<string | null>();
  const { running, clock } = useTimer(task, draft?.timer, timer => {
    change(previous => ({ ...previous, timer }));
    flush();
  });

  useEffect(() => {
    const refresh = () => setHasResult(Boolean(getReview(ids.questionId)));
    refresh();
    window.addEventListener("ielts:sync", refresh);
    const cancel = () => request.current?.abort();
    window.addEventListener("pagehide", cancel);
    return () => {
      cancel();
      request.current = null;
      window.removeEventListener("ielts:sync", refresh);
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
  }), task), [essay, issues, saved, task]);
  const used = new Set(analysis.usedPhrases.map(phraseKey));
  const savedKeys = new Set(saved.map(phraseKey));
  const unused = saved.filter(phrase => !used.has(phraseKey(phrase)));
  const issueCount = issues.length;
  const issuesLabel = (count: number) => count + (count === 1 ? " thing to look at" : " things to look at");
  const controls = useEssayIssues(issueCount);
  const { selected, openIssue, panel, heading, close, closeStrip } = controls;
  const issue = selected === undefined ? undefined : issues[selected - 1];
  const foundCount = structures.filter(({ id }) => analysis.structures[id].length).length;
  const openStructure = chosen === undefined ? firstMissingStructure(structures.map(({ id }) => id), analysis.structures) : chosen;
  const written = Boolean(draft && essay.trim());
  const scoreStatus = pending ? "Checking your essay. It can take a minute."
    : ai ? "AI reads your essay. An estimate, not an official score" : "An example for now";
  const scoreButton = (className?: string) =>
    <Button primary className={className} disabled={pending} onClick={submitReview}>{ai ? "Get my band score" : "See an example result"}</Button>;
  const write = practiceHref("write", ids.questionId);
  const result = resultHref(ids.questionId);

  function leaveCheck() {
    request.current?.abort();
    flush();
  }

  function startAttempt(saved: Submission) {
    if (!changeAndSave(current => newAttempt(current, saved))) return false;
    leaveCheck();
    router.push(write);
    return true;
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

  const parts = segments(paragraphs, task).map((part, index) => {
    const paragraph = paragraphs[index];
    if (!paragraph) return part;
    const locations = issues.filter(issue => issue.start >= paragraph.start && issue.start < paragraph.end);
    const ticks = locations.map(issue => part.fill * (issue.start - paragraph.start) / (paragraph.end - paragraph.start));
    return { ...part, detail: part.detail + (ticks.length ? ", " + issuesLabel(ticks.length) : ""), ticks };
  });

  return <>
    <StepHeader topic={topic} current="check" ids={ids} clock={running ? clock : undefined} onNavigate={leaveCheck}>
      {paragraphs.length > 0 && <EssayLine parts={parts} total={analysis.wordCount + " / " + words}
        mobileStatus={issuesLabel(issueCount)} jump={index => {
          flushSync(() => setTab("mistakes"));
          jumpToParagraph(Math.min(index, paragraphs.length - 1));
        }} />}
    </StepHeader>
    <main className={written ? shared.layout + " " + css.page : shared.layout} data-open={Boolean(issue)} aria-busy={!draft}>
      <div className={shared.main}>
        <StepIntro title="Check your grammar and vocabulary" />
        {written && <a className={css.myWork} href="#teacher">Submit to your teacher &darr;</a>}
        <div className={css.question}><QuestionPanel prompt={question} fold /></div>
        <ChartFold chart={chart} always />
        {draft && (!essay.trim() ? <>
          <p className={css.empty}>Write your essay first, then come back here.</p>
          <Link className={button.button + " " + button.primary + " " + css.next} href={write} onNavigate={leaveCheck}>Go to Write</Link>
        </> : <>
          <div className={css.tabs}>
            {error && <p role="alert" className={css.wideError}>{error}</p>}
            <Tabs label="Check sections" selected={tab} onChange={next => {
              closeStrip();
              setTab(next);
            }} tabs={[
              { id: "mistakes", label: "Mistakes", count: issueCount || undefined, tone: "fix" },
              { id: "sentences", label: "Sentences", count: foundCount + " of " + structures.length },
              { id: "words", label: "Words" },
            ]}>
              <p role="status">{scoreStatus}</p>
              {scoreButton()}
            </Tabs>
          </div>
          <TabPanel id="mistakes" selected={tab}>
            <div className={shared.split + " " + css.essay}>
              <div>
                {analysis.wordCount < words && <p className={css.words}>You have {analysis.wordCount} words. Aim for at least {words}.</p>}
                {chart && <section className={css.checks} aria-label="Task 1 hints">
                  <h2>Task 1 hints</h2>
                  <p>Quick checks without AI. They are not a score.</p>
                  <ul>{task1Checks(essay, chart.kind).map(({ id, name, ok, range, hint }) => <li key={id} data-ok={ok}>
                    <span>{name}</span><strong>
                      {range ? "Found" : ok ? "None" : "Missing"}
                      {ok && <svg aria-hidden width="14" height="14" viewBox="0 0 16 16"><path d="M2 8l4 4 8-8" fill="none" stroke="currentColor" strokeWidth="2.5" /></svg>}
                    </strong>
                    {!ok && <p>{hint}</p>}
                    {!ok && range && <p><Link href={write + "?at=" + range.start + "&to=" + range.end} onNavigate={leaveCheck}>
                      Fix “{essay.slice(range.start, range.end)}” in Write</Link></p>}
                  </li>)}</ul>
                </section>}
                {issueCount ? <div className={shared.summary}>
                  <p>{issuesLabel(issueCount)}. Press a number in the text.</p>
                  <button type="button" className={shared.first} onClick={event => openIssue(1, event.currentTarget, true)}>
                    Show the first
                  </button>
                </div> : <p className={shared.summary}>No common mistakes found. The check covers only frequent ones, so read your essay once more.</p>}
                <EssayIssues essay={essay} paragraphs={paragraphs} controls={controls} />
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
            </div>
          </TabPanel>
          <TabPanel id="sentences" selected={tab}>
            <p className={css.hint}>Try to use each structure at least once. This check looks for patterns, so it can miss some sentences: read your work again yourself.</p>
            <h2 className="sr-only">Sentence structures</h2>
            <ul className={css.structures}>{structures.map(structure => {
              const found = analysis.structures[structure.id];
              return <li key={structure.id}>
                <Fold id={"structure-" + structure.id} title={structure.name} wideOpen
                  note={<span className={css.note}>{found.length ? found.length + " found" : "Not yet"}</span>}
                  open={openStructure === structure.id}
                  onToggle={() => setChosen(openStructure === structure.id ? null : structure.id)}>
                  <p>{structure.description}</p><p className={css.example}>For example: {structure.example}</p>
                  {found.length > 0 && <p className={css.quotes}>In your essay:</p>}
                  {found.slice(0, 2).map(range => <blockquote key={range.start}>{essay.slice(range.start, range.end)}</blockquote>)}
                  {found.length > 2 && <details>
                    <summary>{found.length - 2} more</summary>
                    {found.slice(2).map(range => <blockquote key={range.start}>{essay.slice(range.start, range.end)}</blockquote>)}
                  </details>}
                </Fold>
              </li>;
            })}</ul>
          </TabPanel>
          <TabPanel id="words" selected={tab}>
            <div className={css.pair}>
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
                  : <p>No repeated words found. Common words, such as “people”, are not counted.</p>}
              </section>
            </div>
          </TabPanel>
          {hasResult && <p><Link className={css.lastResult} href={result} onNavigate={leaveCheck}>See my last result</Link></p>}
          <section id="teacher" className={css.section + " " + css.teacher}>
            <SubmitEssay initial={submission} questionId={ids.questionId} promptVersion={promptVersion}
              essay={essay} count={analysis.wordCount} target={words} flush={flush} startAttempt={startAttempt} leave={leaveCheck} />
            <CopyText className={css.submitCopy} label="Copy my plan and essay" fieldLabel="Plan and essay" copied="Copied. Paste it into a message."
              text={buildReport({ topicName: topic, question, type, draft, promptGroups })} />
          </section>
          <div className={css.bottom} data-error={Boolean(error)}>
            <StepBar status={scoreStatus} live>
              {error && <p role="alert" className={css.barError}>{error}</p>}
              {scoreButton(css.score)}
            </StepBar>
          </div>
        </>)}
      </div>
    </main>
  </>;
}
