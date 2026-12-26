import Link from "next/link";
import type { OutlineParagraph, ParagraphSlot } from "@/lib/essay/outline";
import css from "./EssayLine.module.css";

const labels = {intro: "Intro", "body-1": "Body 1", "body-2": "Body 2", conclusion: "Conclusion"};
const slots: ParagraphSlot[] = ["intro", "body-1", "body-2", "conclusion"];

export type LinePart = {
  slot: ParagraphSlot;
  label: string;
  size: number;
  fill: number;
  detail: string;
  badge?: string;
  href?: string;
  ticks?: number[];
};

export function segments(outline: OutlineParagraph[]): LinePart[] {
  return Array.from({length: Math.max(4, outline.length)}, (_, i) => {
    const slot = outline[i]?.slot ?? slots[i] ?? "extra";
    const words = outline[i]?.words ?? 0;
    const size = Math.max(words, slot === "intro" || slot === "conclusion" ? 40 : 85);
    return {
      slot, size, fill: words / size, detail: words + " words",
      label: slot === "extra" ? "Paragraph " + (i + 1) : labels[slot],
    };
  });
}

type Props = { parts: LinePart[]; total: string; mobileStatus?: string; current?: number; jump?: (index: number) => void; onNavigate?: () => void; phoneTotal?: boolean };

export function EssayLine({ parts, total, mobileStatus, current, jump, onNavigate, phoneTotal = true }: Props) {
  const active = current === undefined ? null : parts[current];
  return <div className={css.line}>
    {active && <span className={css.current} data-slot={active.slot}>{active.label}</span>}
    {mobileStatus && <span className={css.current}>{mobileStatus}</span>}
    {!active && !mobileStatus && <div className={css.mobileBadges} aria-hidden>
      {parts.filter(part => part.badge !== undefined).map(({ slot, label, badge }) =>
        <span key={slot} data-slot={slot}>{label}: {badge}</span>)}
    </div>}
    <div className={css.track} style={{gridTemplateColumns: parts.map(p => "minmax(32px," + p.size + "fr)").join(" ")}}>
      {parts.map(({ label, slot, fill, detail, badge, href, ticks }, i) => {
        const content = <>
          <span className={css.label} aria-hidden>{label}{badge === undefined ? "" : ": " + badge}</span>
          <span className={css.bar} aria-hidden>
            <span style={{transform: "scaleX(" + fill + ")"}} />
            {ticks?.map((tick, index) => <i key={index} className={css.tick} style={{left: tick * 100 + "%"}} />)}
          </span>
        </>;
        return jump
          ? <button key={i} aria-label={label + ", " + detail} aria-current={i === current || undefined}
              onMouseDown={event => { if (document.activeElement?.tagName === "TEXTAREA") event.preventDefault(); }}
              onClick={() => jump(i)} data-slot={slot} title={label}>{content}</button>
          : href ? <Link key={i} href={href} onNavigate={onNavigate} className={css.staticPart}
              aria-label={label + (detail ? ", " + detail : "")} data-slot={slot}>{content}</Link>
          : <div key={i} data-slot={slot} className={css.staticPart}>
              <span className="sr-only">{label}{detail && ", " + detail}</span>{content}
            </div>;
      })}
    </div>
    <span className={phoneTotal ? css.count : css.count + " " + css.wideOnly}>{total}</span>
  </div>;
}
