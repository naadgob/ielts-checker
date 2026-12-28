"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { practiceHref, stepHref, type StepIds } from "@/lib/steps";
import { planText } from "@/lib/plan/text";
import { shapes } from "@/lib/plan/shape";
import { taskOf } from "@/lib/tasks";
import { drawingNames } from "@/lib/taskText";
import type { QuestionType, Task1 } from "@/types/content";
import type { TimerState } from "@/types/draft";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { SaveStatus } from "../SaveStatus/SaveStatus";
import { StepIntro } from "../StepIntro/StepIntro";
import { useSavedPhrases } from "../useSavedPhrases";
import { useDraft } from "../useDraft";
import { getOutline, paragraphAt } from "@/lib/essay/outline";
import { Button } from "../Button/Button";
import button from "../Button/Button.module.css";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { EssayLine, segments } from "../EssayLine/EssayLine";
import { HelpPanel, type Tab } from "../HelpPanel/HelpPanel";
import { Visual } from "../Visual/Visual";
import css from "./WriteScreen.module.css";

export function WriteScreen({topic, ids, question, type, phraseBook, chart}: {
  topic: string; ids: StepIds; question: string; type?: QuestionType; phraseBook: [string, string][];
  /** The Task 1 drawing. */
  chart?: Task1;
}) {
  const task = taskOf(ids.questionId);
  const shape = shapes[task];
  const { draft, change, flush, status } = useDraft(ids.questionId);
  const { phrases } = useSavedPhrases(ids.topicId);
  const text = draft?.essay ?? "";
  const ready = draft !== null;
  const [caret, setCaret] = useState(0);
  const [preview, setPreview] = useState<number>();
  const [tab, setTab] = useState<Tab>("Plan");
  const [typing, setTyping] = useState(false);
  const [wide, setWide] = useState(false);
  const [insertion, setInsertion] = useState<{ message: string; undo?: string }>();
  const [fix, setFix] = useState("");
  const editor = useRef<HTMLTextAreaElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const planButton = useRef<HTMLButtonElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const pointerScroll = useRef<number | null>(null);
  const back = useRef<() => void>(() => {});
  const {clock, expired} = useTimer(task, draft?.timer, (timer: TimerState) => {
    change(previous => ({ ...previous, timer }));
    flush();
  });
  const positioned = useRef(false);
  const revealIssue = useRef(false);
  useLayoutEffect(() => {
    if (!ready || positioned.current) return;
    positioned.current = true;
    const url = new URL(location.href);
    const at = url.searchParams.get("at");
    const to = url.searchParams.get("to");
    const valid = at !== null && /^\d+$/.test(at) && Number(at) <= text.length;
    const start = valid ? Number(at) : 0;
    const end = valid && to !== null && /^\d+$/.test(to) && Number(to) > start && Number(to) <= text.length ? Number(to) : start;
    editor.current?.setSelectionRange(start, end);
    setCaret(start);
    revealIssue.current = valid;
    if (end > start) {
      setFix(text.slice(start, end));
      // The selection is visible only with focus. On a phone focus would open the keyboard.
      if (matchMedia("(hover: hover) and (pointer: fine)").matches) editor.current?.focus({ preventScroll: true });
    }
    if (at !== null) {
      url.searchParams.delete("at");
      url.searchParams.delete("to");
      window.history.replaceState(window.history.state, "", url);
    }
  }, [ready, text]);
  const outline = useMemo(() => getOutline(text, task), [text, task]);
  const parts = segments(outline, task);
  const current = Math.min(paragraphAt(text, caret, outline), parts.length - 1);
  const part = parts[preview ?? current] ?? parts[0]!;

  // The mirror wraps like the textarea, including the empty line after Enter.
  function reveal(force = false) {
    const sheet = dialog.current;
    const aboveSheet = sheet?.open && innerWidth < 700;
    if ((!force && !aboveSheet && document.activeElement !== editor.current) || !marker.current) return;
    const view = window.visualViewport;
    const rect = marker.current.getBoundingClientRect();
    const offset = view?.offsetTop ?? 0;
    const top = offset + (aboveSheet ? 100 : innerWidth < 700 ? 56 : 112) + (hint.current?.offsetHeight ?? 0);
    const bottom = aboveSheet ? sheet.getBoundingClientRect().top - 12 : offset + (view?.height ?? innerHeight) - (innerWidth >= 1100 ? 16 : 104);
    if (rect.top < top) window.scrollBy(0, rect.top - top);
    else if (rect.bottom > bottom) window.scrollBy(0, rect.bottom - bottom);
  }
  useLayoutEffect(() => {
    if (!revealIssue.current) {
      reveal();
      return;
    }
    const frame = requestAnimationFrame(() => {
      revealIssue.current = false;
      reveal(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [caret, text]);

  useEffect(() => {
    const media = matchMedia("(min-width: 1100px)");
    const view = window.visualViewport;
    function update() {
      setWide(media.matches);
      if (media.matches && dialog.current?.open) dialog.current.close();
      const style = page.current?.style;
      style?.setProperty("--offset", (view?.offsetTop ?? 0) + "px");
      style?.setProperty("--keyboard", Math.max(0, innerHeight - (view?.height ?? innerHeight) - (view?.offsetTop ?? 0)) + "px");
    }
    function resize() { update(); requestAnimationFrame(() => reveal()); }
    update();
    window.addEventListener("resize", resize);
    view?.addEventListener("resize", resize);
    view?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", resize);
      view?.removeEventListener("resize", resize);
      view?.removeEventListener("scroll", update);
    };
  }, []);

  function open(tab: Tab, index?: number) {
    setPreview(index);
    setTab(tab);
    const box = dialog.current;
    const field = editor.current;
    if (wide || !box || !field) return;
    const from = document.activeElement;
    // Native selection handling can scroll the editor between pointerdown and click.
    const y = pointerScroll.current ?? window.scrollY;
    pointerScroll.current = null;
    const {selectionStart, selectionEnd, selectionDirection} = field;
    back.current = () => {
      if (from instanceof HTMLElement) from.focus({preventScroll: true});
      if (from === field) {
        field.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
        select(field);
      }
      window.scrollTo(0, y);
      requestAnimationFrame(() => window.scrollTo(0, y));
    };
    box.showModal();
    box.querySelector("h2")?.focus({preventScroll: true});
    requestAnimationFrame(() => reveal());
  }

  function jump(i: number) {
    const start = outline[i]?.start;
    if (start === undefined) return open("Plan", i);
    setPreview(undefined);
    editor.current?.focus({preventScroll: true});
    editor.current?.setSelectionRange(start, start);
    setCaret(start);
    requestAnimationFrame(() => reveal());
  }

  function select(field: HTMLTextAreaElement) {
    setCaret(field.selectionDirection === "backward" ? field.selectionStart : field.selectionEnd);
    setPreview(undefined);
  }

  function selectEssay() {
    const field = editor.current;
    field?.focus({ preventScroll: true });
    field?.select();
  }

  function insertPlan() {
    if (!draft) return;
    const { text: planned, missing } = planText(draft.plan, task);
    if (!planned) return;
    const wholeLines = "\n" + text.replace(/\r\n/g, "\n") + "\n";
    if (wholeLines.includes("\n" + planned + "\n")) {
      setInsertion(previous => ({ ...previous, message: "Your plan is already in the essay." }));
    } else {
      const essay = !text.trim() ? planned : text + (text.endsWith("\n") ? "" : "\n") + planned;
      change(previous => ({ ...previous, essay }));
      const gaps = missing.length ? "Not planned yet: " + missing.map(slot => shape.labels[slot]).join(", ") + ". " : "";
      setInsertion({ message: "Your plan is in the essay. " + gaps + "Now improve and connect the sentences.", undo: text });
    }
    if (!wide && dialog.current?.open) {
      back.current = () => planButton.current?.focus({ preventScroll: true });
      dialog.current.close();
      back.current();
    }
  }

  function undoInsertion() {
    if (insertion?.undo === undefined) return;
    const essay = insertion.undo;
    change(previous => ({ ...previous, essay }));
    setInsertion(undefined);
  }

  const saveStatus = <SaveStatus status={status} item="essay" text={text} select={selectEssay} />;
  const help = {task, question, type, plan: draft?.plan, planHref: practiceHref("plan", ids.questionId), insertPlan, position: draft?.analysis.position ?? "", phrases, phraseBook, readHref: stepHref("read", ids), flush, slot: part.slot, label: part.label, tab, change: setTab};
  const next = <Link className={button.button + " " + button.primary + " " + css.next}
    href={practiceHref("check", ids.questionId)} onNavigate={flush}><span><span className={css.nextWord}>Next: </span>Check</span></Link>;
  const mobileEdit = typing && !wide;
  return <div className={css.page} data-typing={mobileEdit} data-chart={!!chart}
      onPointerDownCapture={() => { pointerScroll.current = window.scrollY; }}
      onKeyDownCapture={() => { pointerScroll.current = null; }}>
    <StepHeader topic={topic} ids={ids} current="write" clock={clock} onNavigate={flush}>
      <EssayLine parts={parts} total={outline.reduce((sum, paragraph) => sum + paragraph.words, 0) + " / " + shape.words} current={current} jump={jump}/>
      <div ref={hint} className={css.hint} onMouseDown={e => { if (typing) e.preventDefault(); }}>
        {status === "error" ? saveStatus : insertion
          ? <div className={css.insertion}><p role="status">{insertion.message}</p>
            {insertion.undo !== undefined && <button type="button" onClick={undoInsertion}>Undo</button>}</div>
          : fix ? <p role="status">Fix this: “{fix}”</p>
          : outline.length === 1 && (outline[0]?.words ?? 0) > 60 && <p role="status">{shape.enter}</p>}
      </div>
    </StepHeader>
    <main className={css.main}>
      <div className={css.work}>
        <StepIntro title="Write your essay" />
        {/* Mounted with the draft, so the fold is set before the page scrolls to an issue from Check. */}
        <div className={css.question}>{draft && <QuestionPanel prompt={question} fold={!!draft.essay.trim()} />}</div>
        <label htmlFor="essay" className="sr-only">Your essay</label>
        <div className={css.paper}>
          <div aria-hidden className={css.mirror}>{text.slice(0, caret)}<span ref={marker}>{"\u200b"}</span>{text.slice(caret)}{" "}</div>
          <textarea id="essay" ref={editor} value={text} placeholder="Start with your introduction…"
            spellCheck={false} autoCorrect="off" readOnly={!ready}
            onChange={e => {
              const essay = e.target.value;
              setInsertion(undefined);
              setFix("");
              change(previous => ({ ...previous, essay }));
              select(e.target);
            }}
            onSelect={e => select(e.currentTarget)}
            // No select() here: during focus Chrome has not restored the selection yet and reports 0.
            onFocus={() => setTyping(true)}
            onBlur={() => setTyping(false)}/>
        </div>
        <div className={css.after}><div>{status !== "error" && saveStatus}</div>{next}</div>
        <p role="status" className={css.status}>{expired ? "Time is up. You can keep writing." : ""}</p>
      </div>
      {wide ? <aside className={css.side}>
        {chart && <div className={css.drawing} tabIndex={0}><Visual task={chart}/></div>}
        <HelpPanel {...help}/>
      </aside> :
        <dialog aria-labelledby="help-title" ref={dialog}
          onClick={event => {
            if (event.target !== event.currentTarget) return;
            const box = event.currentTarget.getBoundingClientRect();
            if (event.clientY < box.top || event.clientX < box.left) event.currentTarget.close();
          }}
          onClose={() => { setPreview(undefined); back.current(); }}>
          <HelpPanel {...help} chart={chart} close={() => dialog.current?.close()}/>
        </dialog>}
    </main>
    <nav aria-label="Writing controls" className={css.bottom} onMouseDown={e => { if (typing) e.preventDefault(); }}>
      <Button ref={planButton} onClick={() => open("Plan")}>Plan</Button>
      <Button onClick={() => open("Phrases")}>Phrases</Button>
      {chart && <Button onClick={() => open("Chart")}>{drawingNames[chart.kind]}</Button>}
      <div className={css.clock}>{clock}</div>{next}
    </nav>
  </div>;
}
