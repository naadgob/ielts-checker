"use client";

import { drawingNotes } from "@/lib/taskText";
import type { Task1, Visual as Drawing } from "@/types/content";
import { Maps, Process, Table } from "./Diagrams";
import { Pies } from "./Pies";
import { XYChart } from "./XYChart";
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

function Figure({ visual }: { visual: Drawing }) {
  return <figure className={css.figure}>
    <figcaption>{visual.title}</figcaption>
    {visual.type === "line" || visual.type === "bar" ? <><XYChart visual={visual} /><Numbers visual={visual} /></>
      : visual.type === "pies" ? <><Pies visual={visual} /><Numbers visual={visual} /></>
      : visual.type === "table" ? <Table {...visual} hideTitle />
      : visual.type === "process" ? <Process visual={visual} />
      : <Maps visual={visual} />}
  </figure>;
}

export function Visual({ task }: { task: Task1 }) {
  return <div className={css.drawing}>
    {task.visuals.map((visual, index) => <Figure key={index} visual={visual} />)}
    <p className={css.note}>{drawingNotes[task.kind]}</p>
  </div>;
}
