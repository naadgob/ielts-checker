"use client";

import { drawingNotes } from "@/lib/taskText";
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

function Figure({ id, visual }: { id: string; visual: Drawing }) {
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
    {task.visuals.map((visual, index) => <Figure key={index} id={`${task.id}-${index + 1}`} visual={visual} />)}
    <p className={css.note}>{drawingNotes[task.kind]}</p>
  </div>;
}
