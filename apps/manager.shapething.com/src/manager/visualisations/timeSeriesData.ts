import type { Term } from "@rdfjs/types";
import { termKey } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import type { QueryResult } from "./runQuery.ts";
import { checkedColumns, isProblem, type Columns, type Problem } from "./series.ts";
import type { TextOf } from "./termText.ts";
import { isNumber } from "./values.ts";

export const timeSeries = st("TimeSeries");

// As many lines as there are colours to tell apart.
export const MAX_LINES = 8;

// How precise a time is.
const precisions = ["year", "month", "day", "minute"] as const;
export type Precision = (typeof precisions)[number];

// `at`: in ms, of the clock where it was. One with a time zone is not moved to the reader's: a dinner at
// seven is at seven.
export type Point = { at: number; value: number };
// `name`: absent for a query without lines of its own.
export type Line = { key: string; name: Term | undefined; points: Point[] };
export type TimeLines = { lines: Line[]; precision: Precision };

const TIME = /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?)?)?/;

export function timeOf(term: Term | undefined): { at: number; precision: Precision } | undefined {
  if (term?.termType !== "Literal") return undefined;
  if (!/#(date|dateTime|dateTimeStamp|gYearMonth|gYear)$/.test(term.datatype.value)) {
    return undefined;
  }
  const found = TIME.exec(term.value);
  if (!found) return undefined;
  const [, year, month, day, hour, minute, second] = found;
  const date = new Date(0);
  date.setUTCFullYear(Number(year), Number(month ?? 1) - 1, Number(day ?? 1));
  date.setUTCHours(Number(hour ?? 0), Number(minute ?? 0), Number(second ?? 0));
  return {
    at: date.getTime(),
    precision: hour ? "minute" : day ? "day" : month ? "month" : "year",
  };
}

export const finest = (all: Precision[]): Precision =>
  precisions[Math.max(0, ...all.map((each) => precisions.indexOf(each)))]!;

// The lines of a query's result: one, or one for each value of the column that says which it is on.
export function timeLines(
  result: QueryResult,
  columns: Columns,
  textOf: TextOf,
): TimeLines | Problem {
  const checked = checkedColumns(result, columns, ["timeColumn", "valueColumn"]);
  if (isProblem(checked)) return checked;
  const { timeColumn, valueColumn, lineColumn } = checked;
  const { rows } = result;
  if (!rows.some((row) => timeOf(row[timeColumn]))) return { problem: "time-series-no-dates" };
  if (!rows.some((row) => isNumber(row[valueColumn]))) return { problem: "chart-no-numbers" };

  const lines = new Map<string, Line & { times: Set<number> }>();
  const found: Precision[] = [];
  for (const row of rows) {
    const time = timeOf(row[timeColumn]);
    const term = row[valueColumn];
    const value = isNumber(term) ? Number(term!.value) : NaN;
    if (!time || !Number.isFinite(value)) continue;
    const name = lineColumn ? row[lineColumn] : undefined;
    // A text by what it says, as in a bar chart.
    const key = !name ? "" : name.termType === "Literal" ? `"${name.value}` : termKey(name);
    let line = lines.get(key);
    if (!line) lines.set(key, (line = { key, name, points: [], times: new Set() }));
    // One of them would be hidden by the other.
    if (line.times.has(time.at)) {
      return { problem: "time-series-twice", vars: { time: textOf(row[timeColumn]!) } };
    }
    line.times.add(time.at);
    line.points.push({ at: time.at, value });
    found.push(time.precision);
  }
  if (lines.size > MAX_LINES) {
    return { problem: "time-series-too-many", vars: { count: lines.size, max: MAX_LINES } };
  }
  return {
    lines: [...lines.values()].map(({ key, name, points }) => ({
      key,
      name,
      points: points.sort((a, b) => a.at - b.at),
    })),
    precision: finest(found),
  };
}

// Round numbers around the values, a step apart, with zero unless the values are far from it.
export function valueTicks(values: number[], count = 5): number[] {
  let low = Math.min(...values);
  let high = Math.max(...values);
  if (low > 0 && low < high * 0.6) low = 0;
  if (high < 0 && high > low * 0.6) high = 0;
  if (low === high) {
    low = Math.min(0, low);
    high = Math.max(0, high) || low + 1;
  }
  const rough = (high - low) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((each) => each * power).find((each) => each >= rough)!;
  const first = Math.floor(low / step + 1e-9);
  const last = Math.ceil(high / step - 1e-9);
  // By their number: adding steps up would add up their rounding too.
  return Array.from({ length: last - first + 1 }, (_, index) =>
    Number(((first + index) * step).toPrecision(12)),
  );
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const clockSteps = [1, 5, 15, 30, 60, 180, 360, 720].map((minutes) => minutes * MINUTE);
const daySteps = [1, 2, 7, 14].map((days) => days * DAY);
const monthSteps = [1, 2, 3, 6];

// The times to name along the axis, whole ones: at most `count`, and none finer than the data.
export function timeTicks(
  from: number,
  to: number,
  precision: Precision,
  count = 8,
): { at: number; precision: Precision }[] {
  const steps = [
    ...(precision === "minute" ? clockSteps : []),
    ...(precision === "minute" || precision === "day" ? daySteps : []),
  ];
  const step = steps.find((each) => Math.floor((to - from) / each) + 1 <= count);
  if (step) {
    const unit: Precision = step < DAY ? "minute" : "day";
    const ticks = [];
    // Days are counted from the first one, so there is a name at the start.
    const start = step < DAY ? Math.ceil(from / step) * step : Math.ceil(from / DAY) * DAY;
    for (let at = start; at <= to; at += step) ticks.push({ at, precision: unit });
    return ticks;
  }
  const months = (at: number) => {
    const date = new Date(at);
    return date.getUTCFullYear() * 12 + date.getUTCMonth();
  };
  const atMonth = (month: number) => {
    const date = new Date(0);
    date.setUTCFullYear(Math.floor(month / 12), month % 12, 1);
    return date.getTime();
  };
  const first = atMonth(months(from)) < from ? months(from) + 1 : months(from);
  const last = months(to);
  let every = precision === "year" ? 12 : 1;
  const wider = [...monthSteps, 12].filter((each) => each >= every);
  every =
    wider.find((each) => (last - first) / each + 1 <= count) ??
    // Years, by the round number of them that fits.
    12 *
      [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(
        (years) => (last - first) / (12 * years) + 1 <= count,
      )!;
  const ticks = [];
  for (let month = Math.ceil(first / every) * every; month <= last; month += every) {
    ticks.push({ at: atMonth(month), precision: every >= 12 ? "year" : "month" } as const);
  }
  return ticks;
}

const formats = new Map<string, Intl.DateTimeFormat>();

export function formatTime(at: number, precision: Precision, language: string, short = false) {
  const key = `${language} ${precision} ${short}`;
  const known = formats.get(key);
  if (known) return known.format(at);
  const options: Intl.DateTimeFormatOptions = {
    timeZone: "UTC",
    ...(!(short && precision === "minute") && { year: "numeric" }),
    ...(precision !== "year" && { month: short ? "short" : "long" }),
    ...((precision === "day" || precision === "minute") && { day: "numeric" }),
    ...(precision === "minute" && { hour: "2-digit", minute: "2-digit" }),
  };
  // Making one is slow, and a chart has many times.
  const format = new Intl.DateTimeFormat(language, options);
  formats.set(key, format);
  return format.format(at);
}
