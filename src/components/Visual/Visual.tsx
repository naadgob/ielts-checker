"use client";

import { drawingNotes, kindNames } from "@/lib/taskText";
import type { Task1, Visual as Drawing } from "@/types/content";
import { Process, Table } from "./Diagrams";
import { Art } from "./Art";
import css from "./Visual.module.css";

/** The numbers behind a chart, also for those who cannot see it. */
function Numbers({ visual }: { visual: Extract<Drawing, { type: "line" | "bar" | "pies" }> }) {
  const pies = visual.type === "pies";
  // Years or groups go down the side: there are more of them than series, and a phone is narrow.
  const columns = pies ? visual.charts.map(chart => chart.title) : visual.series.map(series => series.name);
  const rows = pies
    ? visual.charts[0]!.parts.map(({ name }) => ({
      name, values: visual.charts.map(chart => chart.parts.find(part => part.name === name)?.value ?? 0),
    }))
    : visual.x.map((name, index) => ({ name, values: visual.series.map(series => series.values[index]!) }));
  return <details className={css.numbers}>
    <summary>Show the numbers</summary>
    <Table title={visual.title + (pies ? "" : ", " + visual.yTitle)} first="" columns={columns} rows={rows} hideTitle />
  </details>;
}

/** The teacher's picture. A press opens it whole, to zoom in on a phone. */
function Picture({ task, visual }: { task: Task1; visual: Extract<Drawing, { type: "picture" }> }) {
  const src = "/pictures/" + visual.picture;
  return <figure className={css.figure}>
    {visual.title && <figcaption>{visual.title}</figcaption>}
    <a className={css.picture} href={src} target="_blank" rel="noopener">
      {/* Only signed-in people may load it, so the image optimiser cannot. */}
      <img src={src} alt={visual.title || `${kindNames[task.kind]}: ${task.name}`} width={visual.width} height={visual.height}
        style={{ maxWidth: `min(40rem, ${visual.width}px)` }} />
      <span>Open the picture</span>
    </a>
    {visual.numbers && <details className={css.numbers}>
      <summary>Show the numbers</summary>
      <p className={css.typed}>{visual.numbers}</p>
    </details>}
  </figure>;
}

function Figure({ id, visual }: { id: string; visual: Exclude<Drawing, { type: "picture" }> }) {
  return <figure className={css.figure}>
    <figcaption>{visual.title}</figcaption>
    {visual.type === "line" || visual.type === "bar" || visual.type === "pies"
      ? <><Art id={id} title={visual.title} /><Numbers visual={visual} /></>
      : visual.type === "table" ? <Table {...visual} hideTitle />
      : visual.type === "process" ? <Process visual={visual} />
      : <>
        <Art id={id} title={visual.title} />
        {visual.maps.map(map => <p key={map.title} className="sr-only">
          {map.title}: {map.items.map(item => item.label).join(", ")}. North is at the top.
        </p>)}
      </>}
  </figure>;
}

export function Visual({ task }: { task: Task1 }) {
  return <div className={css.drawing}>
    {task.visuals.map((visual, index) => visual.type === "picture"
      ? <Picture key={index} task={task} visual={visual} />
      : <Figure key={index} id={`${task.id}-${index + 1}`} visual={visual} />)}
    {/* "Made up" would not be true of the teacher's own material. */}
    {task.visuals.some(visual => visual.type !== "picture") && <p className={css.note}>{drawingNotes[task.kind]}</p>}
  </div>;
}
