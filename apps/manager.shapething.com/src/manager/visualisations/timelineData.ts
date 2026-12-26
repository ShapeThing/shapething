import type { Term } from "@rdfjs/types";
import { termKey } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import type { QueryResult } from "./runQuery.ts";
import { checkedColumns, isProblem, type Columns, type Problem } from "./series.ts";
import { finest, timeOf, type Precision } from "./timeSeriesData.ts";

export const timeline = st("Timeline");

type Time = { at: number; precision: Precision };

// A row of the timeline. `from` and `to` are where its bar is, in ms: a year goes on to the end of it.
export type Period = {
  key: string;
  title: Term | undefined;
  thing: Term | undefined;
  start: Time;
  // Absent when it has none of its own.
  end: Time | undefined;
  // It has no end, where others can have one: it goes on until now.
  isOngoing: boolean;
  from: number;
  to: number;
};

// `name`: absent for the rows without one, or when they are not grouped.
export type Lane = { key: string; name: Term | undefined; periods: Period[] };

export type TimelineData = {
  lanes: Lane[];
  from: number;
  to: number;
  precision: Precision;
  // How many rows end before they start.
  backwards: number;
};

// When a time is over: a year at the end of it. One of a minute is a moment.
export function endOf({ at, precision }: Time): number {
  const date = new Date(at);
  if (precision === "year") date.setUTCFullYear(date.getUTCFullYear() + 1);
  else if (precision === "month") date.setUTCMonth(date.getUTCMonth() + 1);
  else if (precision === "day") date.setUTCDate(date.getUTCDate() + 1);
  return date.getTime();
}

// The periods of a query's result: a row of its own for each, as one thing can have several. The groups are
// in the order they are found, the periods in each in the order of time. `now` is in ms.
export function timelineData(
  { rows, variables }: Pick<QueryResult, "rows" | "variables">,
  columns: Columns,
  now: number,
): TimelineData | Problem {
  const checked = checkedColumns({ variables }, columns, ["titleColumn", "startColumn"]);
  if (isProblem(checked)) return checked;
  const { titleColumn, startColumn, endColumn, laneColumn, thingColumn } = checked;

  const lanes = new Map<string, Lane>();
  const all: Period[] = [];
  let backwards = 0;
  rows.forEach((row, index) => {
    const start = timeOf(row[startColumn]);
    if (!start) return;
    const end = endColumn ? timeOf(row[endColumn]) : undefined;
    if (end && endOf(end) < start.at) {
      backwards++;
      return;
    }
    const isOngoing = endColumn !== undefined && !row[endColumn] && start.at <= now;
    const title = row[titleColumn];
    const period: Period = {
      key: String(index),
      title,
      // A title that is a thing itself links to that.
      thing: thingColumn ? row[thingColumn] : title,
      start,
      end,
      isOngoing,
      from: start.at,
      to: isOngoing ? now : endOf(end ?? start),
    };
    const name = laneColumn ? row[laneColumn] : undefined;
    // A text by what it says, as in a bar chart.
    const key = !name ? "" : name.termType === "Literal" ? `"${name.value}` : termKey(name);
    let lane = lanes.get(key);
    if (!lane) lanes.set(key, (lane = { key, name, periods: [] }));
    lane.periods.push(period);
    all.push(period);
  });
  if (all.length === 0 && backwards === 0) return { problem: "timeline-no-dates" };
  // Not Math.min(...): there can be more rows than a function takes arguments.
  let from = Infinity;
  let to = -Infinity;
  for (const period of all) {
    from = Math.min(from, period.from);
    to = Math.max(to, period.to);
  }
  for (const { periods } of lanes.values()) periods.sort((a, b) => a.from - b.from || a.to - b.to);
  return {
    lanes: [...lanes.values()],
    from,
    to,
    precision: finest([
      ...new Set(all.flatMap(({ start, end }) => [start.precision, end?.precision ?? "year"])),
    ]),
    backwards,
  };
}

// The first `count` periods, in their groups.
export function firstPeriods(lanes: Lane[], count: number): Lane[] {
  let left = count;
  return lanes.flatMap((lane) => {
    const periods = lane.periods.slice(0, left);
    left -= periods.length;
    return periods.length > 0 ? [{ ...lane, periods }] : [];
  });
}
