import type { ReactNode } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import { ChartProblem } from "./ChartFrame.tsx";
import { savedQuery } from "./queryText.ts";
import { prefixesOf, queryWithPrefixes } from "./queryWithPrefixes.ts";
import type { QueryResult } from "./runQuery.ts";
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
};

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
  const series = seriesOf(store, term).map((it) => {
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
    // Nothing found is an empty chart, not a query without the right columns.
    if (outcome.result.rows.length === 0) return [];
    const data = read(outcome.result, columns);
    if (isProblem(data)) return problem(data);
    drawn.push({ slot, query, prefixes: prefixesOf(text), result: outcome.result, data });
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
