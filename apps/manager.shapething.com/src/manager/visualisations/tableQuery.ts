import { renamePrefixes, selectClause, splitSelect } from "../data-model/selectClause.ts";
import { prefixesOf } from "./queryWithPrefixes.ts";
import type { Problem } from "./series.ts";
import { MERGE, QUERY } from "./tableData.ts";
import type { Combine, SavedSeries } from "./useSeries.tsx";

// The rows of all queries of a table, below each other: one query with each of them as a subquery of a
// UNION, whose columns have the names of those of the table. A single one is run as it is.
export const combineTable: Combine = (all) => {
  const problems: ReturnType<Combine>["problems"] = [];
  const good = all.filter((each) => {
    const problem = problemOf(each, all.length > 1);
    if (problem) problems.push({ query: each.query, problem });
    return !problem;
  });
  const [first] = good;
  if (!first || good.length === 1) return { series: good, problems };
  // In the order of the table. One without a heading is called what the first query with it does.
  const shown = new Map<number, SavedSeries["shown"][number]>();
  for (const each of good.flatMap((series) => series.shown)) {
    if (!shown.has(each.index)) shown.set(each.index, { ...each, column: columnAt(each.index) });
  }
  return {
    series: [
      {
        ...first,
        shown: [...shown.values()].sort((a, b) => a.index - b.index),
        text: unionOf(good),
      },
    ],
    problems,
  };
};

const columnAt = (index: number) => `table_column_${index}`;

// Why a query can't be in a table, or not with others.
function problemOf(
  { text, shown, mergeColumn }: SavedSeries,
  isCombined: boolean,
): Problem | undefined {
  if (!text) return { problem: "chart-no-query" };
  const parts = splitSelect(text);
  if (!parts) return { problem: "table-no-select" };
  if (!isCombined) return undefined;
  if (shown.length === 0) return { problem: "table-query-unused" };
  // A subquery is over the graphs of the whole query. A single one can still be named inside it.
  if (parts.named || parts.from.length > 1 || /\bBASE\s*</i.test(parts.before)) {
    return { problem: "table-not-combined" };
  }
  // None are known of SELECT *.
  const { variables } = selectClause(text);
  const used = [...shown.map(({ column }) => column), ...(mergeColumn ? [mergeColumn] : [])];
  const gone = used.find(
    (column) =>
      !/^[\p{L}\d_]+$/u.test(column) || (variables.length > 0 && !variables.includes(column)),
  );
  return gone === undefined ? undefined : { problem: "chart-no-column", vars: { column: gone } };
}

function unionOf(series: SavedSeries[]): string {
  const prefixes = new Map<string, string>();
  // There is something to merge when two of them say on what.
  const isMerged = series.filter(({ mergeColumn }) => mergeColumn).length > 1;
  const parts = series.map(({ text, shown, mergeColumn }, index) => {
    const { before, select, from } = splitSelect(text!)!;
    // The prologue is shared: a prefix two queries have for different namespaces gets another name.
    const renamed = new Map<string, string>();
    for (const [prefix, namespace] of Object.entries(prefixesOf(before))) {
      let name = prefix;
      while ((prefixes.get(name) ?? namespace) !== namespace) name = `q${index}${name}`;
      prefixes.set(name, namespace);
      renamed.set(prefix, name);
    }
    // A blank node can't be in two parts of a query by the same label.
    const rename = (part: string) =>
      renamePrefixes(part, (prefix) =>
        prefix === "_" ? `_:q${index}_` : `${renamed.get(prefix) ?? prefix}:`,
      );
    const columns = shown.map(({ column, index }) => `(?${column} AS ?${columnAt(index)})`);
    if (isMerged && mergeColumn) columns.push(`(?${mergeColumn} AS ?${MERGE})`);
    // The line break is for a comment it ends with.
    return `{
SELECT (${index} AS ?${QUERY}) ${columns.join(" ")} WHERE {
${from[0] ? `GRAPH ${rename(from[0])} ` : ""}{
${rename(select)}
}
}
}`;
  });
  const indexes = new Set(series.flatMap(({ shown }) => shown.map(({ index }) => index)));
  const columns = [...indexes].sort((a, b) => a - b).map((index) => `?${columnAt(index)}`);
  if (isMerged) columns.push(`?${QUERY}`, `?${MERGE}`);
  return `${[...prefixes].map(([name, namespace]) => `PREFIX ${name}: <${namespace}>\n`).join("")}SELECT ${columns.join(" ")} WHERE {
${parts.join("\nUNION\n")}
}
ORDER BY ?${QUERY}`;
}
