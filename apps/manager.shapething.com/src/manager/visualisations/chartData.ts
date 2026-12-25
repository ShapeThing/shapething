import type { Term } from "@rdfjs/types";
import { termKey } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import type { QueryResult } from "./runQuery.ts";
import { checkedColumns, isProblem, type Columns, type Problem } from "./series.ts";
import { isNumber } from "./values.ts";

export const barChart = st("BarChart");

export type BarColumns = { labelColumn: string; valueColumn: string };

// The columns a series draws, or what is wrong with them.
export function barColumns(result: QueryResult, columns: Columns): BarColumns | Problem {
  const checked = checkedColumns(result, columns, ["labelColumn", "valueColumn"]);
  if (isProblem(checked)) return checked;
  if (!result.rows.some((row) => isNumber(row[checked.valueColumn]))) {
    return { problem: "chart-no-numbers" };
  }
  return checked;
}

// A label with the value each series has for it, if any.
export type Bars = { key: string; label: Term | undefined; values: (number | undefined)[] };

// The rows of every series, those with the same label together, in the order they are found. A label a
// series has more than once, such as of two people with one name, stays apart: adding them up or
// leaving one out would show a value no query found.
export function barsOf(series: { rows: QueryResult["rows"]; columns: BarColumns }[]): Bars[] {
  const bars = new Map<string, Bars>();
  series.forEach(({ rows, columns }, index) => {
    const times = new Map<string, number>();
    for (const row of rows) {
      const term = row[columns.valueColumn];
      const value = isNumber(term) ? Number(term!.value) : NaN;
      if (!Number.isFinite(value)) continue;
      const label = row[columns.labelColumn];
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
