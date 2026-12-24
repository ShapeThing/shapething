import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { columnNamed } from "./columns.ts";
import { isNumber } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";

export const barChart = st("BarChart");

// One st:series of a chart: a saved query, and which columns of its result to draw. `query` is absent
// when it was deleted.
export type Series = {
  node: Resource;
  query: Resource | undefined;
  labelColumn: string | undefined;
  valueColumn: string | undefined;
};

export function seriesOf(store: RdfStore, chart: Resource): Series[] {
  return store.getQuads(chart, st("series")).map(({ object }) => {
    const node = object as Resource;
    return {
      node,
      query: store.getQuads(node, st("query"))[0]?.object as Resource | undefined,
      labelColumn: columnNamed(store, node, "labelColumn"),
      valueColumn: columnNamed(store, node, "valueColumn"),
    };
  });
}

export type Columns = { label: string; value: string };

// The columns a series draws: those it names, or else the first with text (or else with anything but
// numbers) and the first with numbers. Or the message that says why there are none.
export function columnsOf(
  { variables, rows }: QueryResult,
  { labelColumn, valueColumn }: Pick<Series, "labelColumn" | "valueColumn">,
): Columns | { problem: "chart-no-column" | "chart-no-numbers"; column?: string } {
  for (const column of [labelColumn, valueColumn]) {
    if (column && !variables.includes(column)) return { problem: "chart-no-column", column };
  }
  const some = (test: (term: Term) => boolean) =>
    variables.find((variable) => rows.some((row) => row[variable] && test(row[variable])));
  const value = valueColumn ?? some(isNumber);
  if (!value || !rows.some((row) => isNumber(row[value]))) return { problem: "chart-no-numbers" };
  const label =
    labelColumn ??
    some((term) => term.termType === "Literal" && !isNumber(term)) ??
    some((term) => !isNumber(term)) ??
    value;
  return { label, value };
}

// A label with the value each series has for it, if any.
export type Bars = { key: string; label: Term | undefined; values: (number | undefined)[] };

// The rows of every series, those with the same label together, in the order they are found. A label a
// series has more than once, such as of two people with one name, stays apart: adding them up or
// leaving one out would show a value no query found.
export function barsOf(series: { rows: QueryResult["rows"]; columns: Columns }[]): Bars[] {
  const bars = new Map<string, Bars>();
  series.forEach(({ rows, columns }, index) => {
    const times = new Map<string, number>();
    for (const row of rows) {
      const term = row[columns.value];
      const value = isNumber(term) ? Number(term!.value) : NaN;
      if (!Number.isFinite(value)) continue;
      const label = row[columns.label];
      // A text by what it says: "Dutch" and "Dutch"@en read the same.
      const name = !label ? "" : label.termType === "Literal" ? `"${label.value}` : termKey(label);
      const time = (times.get(name) ?? 0) + 1;
      times.set(name, time);
      const key = `${name}\u0000${time}`;
      let found = bars.get(key);
      if (!found) bars.set(key, (found = { key, label, values: series.map(() => undefined) }));
      found.values[index] = value;
    }
  });
  return [...bars.values()];
}

// Where bars start and end, as fractions of the width: from zero, which is always in the chart.
export function scaleOf(bars: Bars[]) {
  let low = 0;
  let high = 0;
  for (const { values } of bars) {
    for (const value of values) {
      low = Math.min(low, value ?? 0);
      high = Math.max(high, value ?? 0);
    }
  }
  const span = high - low || 1;
  return {
    zero: -low / span,
    bar: (value: number) => ({
      start: (Math.min(value, 0) - low) / span,
      size: Math.abs(value) / span,
    }),
  };
}
