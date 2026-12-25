import { use, type ReactNode } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import { ChartProblem } from "./ChartFrame.tsx";
import { PreviewContext } from "./preview.ts";
import { savedQuery } from "./queryText.ts";
import { prefixesOf, queryWithPrefixes } from "./queryWithPrefixes.ts";
import { columnName } from "./resultTerms.tsx";
import type { QueryResult, Unpaired } from "./runQuery.ts";
import { isProblem, seriesOf, type Columns, type Problem } from "./series.ts";
import { useQueryRuns } from "./useQueryRuns.ts";

// A series that can be drawn. `slot`: its place among all of the visualisation's, which its colour
// follows, so it keeps that when another one fails.
export type DrawnSeries<Data> = {
  slot: number;
  query: Resource;
  prefixes: Record<string, string>;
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

// The series of a visualisation with what their queries find, as they are now, also when one is edited
// but not saved yet. `read` makes what is drawn of a result, or says what is wrong with it.
export function useSeries<Data extends object>(
  term: Resource,
  read: (result: QueryResult, columns: Columns) => Data | Problem,
): {
  enabled: boolean;
  running: boolean;
  again: () => void;
  count: number;
  drawn: DrawnSeries<Data>[];
  problems: ReactNode[];
} {
  const { store } = useDataModel();
  const preview = use(PreviewContext);
  const series = (preview ?? seriesOf(store, term)).map((it) => {
    const text = it.query && savedQuery(store, it.query)?.text;
    return { ...it, text: it.query && text && queryWithPrefixes(store, it.query, text) };
  });
  // Once each: two series can draw two columns of one query.
  const texts = [...new Set(series.flatMap(({ text }) => text || []))];
  const { enabled, outcomes, running, again } = useQueryRuns(texts);

  const drawn: DrawnSeries<Data>[] = [];
  const problems = series.flatMap(({ query, text, columns }, slot) => {
    const problem = ({ problem, vars }: Problem) => [
      <ChartProblem
        key={slot}
        id={problem}
        vars={vars}
        query={series.length > 1 ? query : undefined}
      />,
    ];
    if (!query || !text) return problem({ problem: "chart-no-query" });
    const outcome = outcomes?.find((outcome) => outcome.query === text);
    // Still running for the first time, or since the query changed.
    if (!outcome) return [];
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
    const result = resultOf(outcome.result, columns);
    if ("unpaired" in result) {
      const [one, other] = result.unpaired.map((column) => columnName(column, prefixes));
      const { subject } = result;
      const thing =
        subject.termType === "NamedNode" ? columnName(subject.value, prefixes) : subject.value;
      return problem({ problem: "chart-unpaired", vars: { thing, one: one!, other: other! } });
    }
    const data = read(result, columns);
    if (isProblem(data)) return problem(data);
    const isShared = series.some((other, index) => index !== slot && other.query?.equals(query));
    const column =
      isShared && columns.valueColumn ? columnName(columns.valueColumn, prefixes) : undefined;
    drawn.push({ slot, query, prefixes, result, data, column });
    return [];
  });
  return {
    enabled,
    // Until the first outcome, too.
    running: running || (!outcomes && texts.length > 0),
    again,
    count: series.length,
    drawn,
    problems,
  };
}
