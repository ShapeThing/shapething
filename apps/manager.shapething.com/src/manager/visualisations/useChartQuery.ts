import { sh } from "@shapething/shacl-renderer";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import type { Problem } from "./columns.ts";
import { prefixesOf, queryWithPrefixes } from "./queryWithPrefixes.ts";
import type { QueryResult } from "./runQuery.ts";
import { useQueryRuns } from "./useQueryRuns.ts";

// The result of the one query of a chart, as it is now, also when it is edited but not saved yet; or why
// there is none. Neither while it runs for the first time, or when it finds nothing.
export function useChartQuery(query: Resource | undefined): {
  enabled: boolean;
  running: boolean;
  again: () => void;
  result?: QueryResult;
  prefixes: Record<string, string>;
  problem?: Problem;
} {
  const { store } = useDataModel();
  const saved = query && store.getQuads(query, sh("select"))[0]?.object.value;
  const text = query && saved && queryWithPrefixes(store, query, saved);
  const { enabled, outcomes, running, again } = useQueryRuns(text ? [text] : []);
  const outcome = outcomes?.find((outcome) => outcome.query === text);
  const shared = {
    enabled,
    // Until the first outcome, too.
    running: running || (!!text && !outcome),
    again,
    prefixes: text ? prefixesOf(text) : {},
  };
  if (!text) return { ...shared, problem: { problem: "chart-without-query" } };
  if (!outcome) return shared;
  if ("error" in outcome) {
    return { ...shared, problem: { problem: "query-failed", vars: { error: outcome.error } } };
  }
  // Nothing found is an empty chart, not a query without the right columns.
  return outcome.result.rows.length > 0 ? { ...shared, result: outcome.result } : shared;
}
