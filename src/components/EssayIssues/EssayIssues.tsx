"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import type { EssayPiece, splitEssay } from "@/lib/essay/pieces";
import type { TextRange } from "@/types/essay";
import { Button } from "../Button/Button";
import { useInlinePanel } from "../useInlinePanel";
import css from "./EssayIssues.module.css";

function groupPieces(pieces: EssayPiece[]) {
  const groups: EssayPiece[][] = [];
  for (const piece of pieces) {
    const last = groups.at(-1);
    if (piece.issue !== null && last?.[0]?.issue === piece.issue) last.push(piece);
    else groups.push([piece]);
  }
  return groups;
}

export function useEssayIssues(count: number, openFirst = true) {
  const triggers = useRef(new Map<number, HTMLSpanElement>());
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const media = matchMedia("(min-width: 1100px)");
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const panel = useInlinePanel<number>(
    openFirst && wide && count > 0 ? { value: 1, trigger: () => triggers.current.get(1) } : undefined,
  );

  function openIssue(number: number, trigger: HTMLElement, scroll = false) {
    const fragment = triggers.current.get(number);
    if (scroll) fragment?.scrollIntoView({ block: "center" });
    panel.setActive({ value: number, trigger: fragment ?? trigger });
  }

  // From 1100px the panel stays inside its tab; below, it lies over the page.
  function closeStrip() {
    if (!wide && panel.selected !== undefined) panel.close();
  }

  return { ...panel, triggers, openIssue, closeStrip };
}

export function jumpToParagraph(index: number) {
  const paragraph = document.getElementById("essay-paragraph-" + index);
  paragraph?.scrollIntoView({ block: "start" });
  paragraph?.focus({ preventScroll: true });
}

export function EssayIssues({ essay, paragraphs, controls, highlight, issueLabel = "Issue" }: {
  essay: string;
  paragraphs: ReturnType<typeof splitEssay>;
  controls: ReturnType<typeof useEssayIssues>;
  highlight?: TextRange | null;
  issueLabel?: string;
}) {
  const { openIssue, selected, triggers } = controls;
  return paragraphs.map(({ label, slot, pieces }, index) =>
    <section key={index} id={"essay-paragraph-" + index} className={css.paragraph} tabIndex={-1}>
      <h3><mark data-slot={slot}>{label}</mark></h3>
      <p>{groupPieces(pieces).map(group => {
        const { start, issue: number } = group[0]!;
        const content = group.map(piece => {
          const text = essay.slice(piece.start, piece.end);
          if (highlight && piece.start >= highlight.start && piece.end <= highlight.end) {
            return <span className={css.highlight} key={piece.start} tabIndex={-1}>{text}</span>;
          }
          return piece.phrase && highlight === undefined
            ? <mark className={css.phrase} key={piece.start}>{text}</mark>
            : <Fragment key={piece.start}>{text}</Fragment>;
        });
        if (number === null) return <Fragment key={start}>{content}</Fragment>;
        const text = essay.slice(start, group.at(-1)!.end);
        return <span key={start} role="button" tabIndex={0} className={css.issue}
          ref={element => {
            if (element) triggers.current.set(number, element);
            else triggers.current.delete(number);
          }}
          aria-label={issueLabel + " " + number + ": " + text} aria-expanded={selected === number}
          onClick={event => openIssue(number, event.currentTarget)}
          onKeyDown={event => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openIssue(number, event.currentTarget);
            }
          }}>{content}<sup aria-hidden>{number}</sup></span>;
      })}</p>
    </section>);
}

export function EssayIssueActions({ controls, count }: { controls: ReturnType<typeof useEssayIssues>; count: number }) {
  const { selected, triggers, openIssue } = controls;
  if (selected === undefined) return null;

  function open(number: number) {
    const trigger = triggers.current.get(number);
    if (trigger) openIssue(number, trigger, true);
  }

  return <div className={css.actions}>
    <Button disabled={selected === 1} onClick={() => open(selected - 1)}>Previous</Button>
    <Button disabled={selected === count} onClick={() => open(selected + 1)}>Next</Button>
  </div>;
}
