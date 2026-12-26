import { use, type ReactNode } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import { ChartProblem } from "./ChartFrame.tsx";
import { PreviewContext } from "./preview.ts";
import { savedQuery } from "./queryText.ts";
import { prefixesOf, queryWithPrefixes } from "./queryWithPrefixes.ts";
import { columnName } from "./resultTerms.tsx";
import type { QueryResult, Unpaired } from "./runQuery.ts";
import {
  isProblem,
  seriesOf,
  type Columns,
  type Problem,
  type Series,
  type ShownColumn,
} from "./series.ts";
import { useTexts, type TextOf } from "./termText.ts";
import { useQueryRuns } from "./useQueryRuns.ts";

// A series that can be drawn. `slot`: its place among all of the visualisation's, which its colour
// follows, so it keeps that when another one fails.
export type DrawnSeries<Data> = {
  slot: number;
  query: Resource;
  result: QueryResult;
  data: Data;
  // The column its numbers are in, when another series is of the same query: their names are the same.
  column: string | undefined;
};

// The result with the rows of the columns that are drawn alone. The same one each time: what is drawn is
// kept by it.
const drawnResults = new WeakMap<QueryResult, Map<string, ReturnType<typeof readOnly>>>();

function resultOf(result: QueryResult, columns: Columns) {
  const names = Object.values(columns).flatMap((column) => column ?? []);
  const key = JSON.stringify(names);
  let known = drawnResults.get(result);
  if (!known) drawnResults.set(result, (known = new Map()));
  let found = known.get(key);
  if (!found) known.set(key, (found = readOnly(result, names)));
  return found;
}

function readOnly(result: QueryResult, names: string[]): QueryResult | Unpaired {
  const rows = result.rowsOf?.(names);
  if (!rows) return result;
  return "unpaired" in rows ? rows : { ...result, rows };
}

// A series with the text of its query, when it has any.
export type SavedSeries = Series & { text: string | undefined };

// Makes one series of several, whose query does what theirs do; with what is wrong with those it leaves out.
export type Combine = (series: SavedSeries[]) => {
  series: SavedSeries[];
  problems: { query: Resource | undefined; problem: Problem }[];
};

// The series of a visualisation with what their queries find, as they are now, also when one is edited
// but not saved yet. `read` makes what is drawn of a result, or says what is wrong with it.
export function useSeries<Data extends object>(
  term: Resource,
  read: (
    result: QueryResult,
    columns: Columns,
    textOf: TextOf,
    shown: ShownColumn[],
  ) => Data | Problem,
  combine: Combine = (series) => ({ series, problems: [] }),
): {
  enabled: boolean;
  running: boolean;
  again: () => void;
  count: number;
  drawn: DrawnSeries<Data>[];
  problems: ReactNode[];
  // What the values it draws read as.
  textOf: TextOf;
} {
  const { store } = useDataModel();
  const preview = use(PreviewContext);
  const all = (preview ?? seriesOf(store, term)).map((it) => {
    const text = it.query && savedQuery(store, it.query)?.text;
    return {
      ...it,
      text: it.query && text ? queryWithPrefixes(store, it.query, text) : undefined,
    };
  });
  const { series: saved, problems: apart } = combine(all);
  // Once each: two series can draw two columns of one query.
  const texts = [...new Set(saved.flatMap(({ text }) => text || []))];
  const { enabled, outcomes, running, again } = useQueryRuns(texts);
  const series = saved.map((it) => {
    const outcome = outcomes?.find((outcome) => outcome.query === it.text);
    const found = outcome && "result" in outcome ? outcome.result : undefined;
    // A table is of a SELECT query, whose rows are what it says they are.
    const result = found && (it.shown.length > 0 ? found : resultOf(found, it.columns));
    return { ...it, outcome, result };
  });
  // The whole dataset is behind each result, so one can say what the things of all are called.
  const { textOf, ready } = useTexts(
    series.flatMap(({ result, columns, shown }) => {
      if (!result) return [];
      if ("unpaired" in result) return [result.subject];
      const names = [...Object.values(columns), ...shown.map(({ column }) => column)];
      return result.rows.flatMap((row) => names.flatMap((name) => (name && row[name]) || []));
    }),
    outcomes?.flatMap((outcome) => ("result" in outcome ? outcome.result.describe : []))[0],
  );

  const drawn: DrawnSeries<Data>[] = [];
  const leftOut = apart.map(({ query, problem: { problem, vars } }, index) => (
    <ChartProblem
      key={`apart-${index}`}
      id={problem}
      vars={vars}
      query={all.length > 1 ? query : undefined}
    />
  ));
  const problems = series.flatMap(({ query, text, columns, shown, outcome, result }, slot) => {
    const problem = ({ problem, vars }: Problem) => [
      <ChartProblem
        key={slot}
        id={problem}
        vars={vars}
        query={series.length > 1 ? query : undefined}
      />,
    ];
    if (!query || !text) return problem({ problem: "chart-no-query" });
    // Still running for the first time, or since the query changed.
    if (!outcome || !ready) return [];
    if ("error" in outcome) {
      return problem({ problem: "query-failed", vars: { error: outcome.error } });
    }
    // Nothing found is an empty chart, not a query without the right columns. Beside others it is said
    // which one that is.
    if (outcome.result.rows.length === 0) {
      return series.length > 1
        ? [<ChartProblem key={slot} id="chart-query-empty" query={query} isNote />]
        : [];
    }
    const prefixes = prefixesOf(text);
    if (!result) return [];
    if ("unpaired" in result) {
      const [one, other] = result.unpaired.map((column) => columnName(column, prefixes));
      const thing = textOf(result.subject);
      return problem({ problem: "chart-unpaired", vars: { thing, one: one!, other: other! } });
    }
    const data = read(result, columns, textOf, shown);
    if (isProblem(data)) {
      const { problem: id, vars } = data;
      const column = id === "chart-no-column" && String(vars?.column);
      return problem(
        column ? { problem: id, vars: { column: columnName(column, prefixes) } } : data,
      );
    }
    const isShared = series.some((other, index) => index !== slot && other.query?.equals(query));
    const column =
      isShared && columns.valueColumn ? columnName(columns.valueColumn, prefixes) : undefined;
    drawn.push({ slot, query, result, data, column });
    return [];
  });
  return {
    enabled,
    // Until the first outcome, too.
    running: running || (!outcomes && texts.length > 0) || !ready,
    again,
    count: all.length,
    drawn,
    problems: [...leftOut, ...problems],
    textOf,
  };
}
