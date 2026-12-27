import { kindNames } from "@/lib/taskText";
import type { Task1, Visual } from "@/types/content";

// The drawing in plain words, so the AI can check the student's numbers.

const table = (rows: (string | number)[][]) => rows.map(row => row.join(" | ")).join("\n");

type MapVisual = Extract<Visual, { type: "maps" }>;

/** Where the middle of a thing lies, on a grid of three by three. North is at the top. */
function position({ x, y, w, h }: MapVisual["maps"][number]["items"][number], width: number, height: number) {
  const third = (at: number, size: number) => Math.min(2, Math.floor(at / size * 3));
  const name = [["north", "", "south"][third(y + h / 2, height)], ["west", "", "east"][third(x + w / 2, width)]];
  const place = name.filter(Boolean).join("-") || "centre";
  return w > width * 0.8 ? place + ", from west to east" : place;
}

function body(visual: Exclude<Visual, { type: "picture" }>): string {
  switch (visual.type) {
    case "line":
    case "bar":
      return "Unit: " + visual.yTitle + "\n" + table([["", ...visual.series.map(series => series.name)],
        ...visual.x.map((name, i) => [name, ...visual.series.map(series => series.values[i]!)])]);
    case "pies":
      return table([["", ...visual.charts.map(chart => chart.title)],
        ...visual.charts[0]!.parts.map(({ name }) =>
          [name, ...visual.charts.map(chart => chart.parts.find(part => part.name === name)?.value ?? 0)])]);
    case "table":
      return table([[visual.first, ...visual.columns], ...visual.rows.map(row => [row.name, ...row.values])]);
    case "process":
      return visual.stages.map((stage, i) => `${i + 1}. ${stage.title}: ${stage.text}`).join("\n")
        + (visual.cycle ? "\nIt is a cycle: after the last step it starts again." : "");
    case "maps":
      return visual.maps.map(map => map.title + ":\n" + map.items
        .map(item => `- ${item.label}: ${position(item, visual.width, visual.height)}`).join("\n")).join("\n");
  }
}

const types: Record<Exclude<Visual["type"], "picture">, string> = {
  line: "Line graph", bar: "Bar chart", pies: "Pie charts", table: "Table", process: "Process diagram", maps: "Maps",
};

export function visualText(task: Task1): string {
  return task.visuals.map(visual => visual.type === "picture"
    ? `${kindNames[task.kind]} (attached picture)${visual.title && ": " + visual.title}\n`
      + (visual.numbers ?? "The numbers were not typed in. Read them from the attached picture.")
    : `${types[visual.type]}: ${visual.title}\n${body(visual)}`).join("\n\n");
}
