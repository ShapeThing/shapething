import type { Term } from "@rdfjs/types";
import { termKey } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import type { QueryResult } from "./runQuery.ts";
import { checkedColumns, isProblem, type Columns, type Problem } from "./series.ts";
import type { TextOf } from "./termText.ts";

export const network = st("Network");

// More than this is no network to read, and takes long to lay out.
export const MAX_NODES = 150;
export const MAX_LINES = 300;

export type NetworkNode = { key: string; term: Term; text: string };
// One line for two things, however many rows are about them. `forward` and `backward`: what the relations
// from `from` to `to`, and those back, are called.
export type NetworkLine = {
  key: string;
  from: string;
  to: string;
  forward: Set<string>;
  backward: Set<string>;
  isForward: boolean;
  isBackward: boolean;
};
export type NetworkData = { nodes: NetworkNode[]; lines: NetworkLine[] };

// What a query's result links: a row with only one of the two is a thing without a line.
export function networkData(
  result: Pick<QueryResult, "rows" | "variables">,
  columns: Columns,
  textOf: TextOf,
): NetworkData | Problem {
  const checked = checkedColumns(result, columns, ["fromColumn", "toColumn"]);
  if (isProblem(checked)) return checked;
  const { fromColumn, fromNameColumn, toColumn, toNameColumn, relationColumn } = checked;
  const nodes = new Map<string, NetworkNode>();
  const lines = new Map<string, NetworkLine>();
  const nodeOf = (row: Record<string, Term>, column: string, names: string | undefined) => {
    const term = row[column];
    if (!term) return undefined;
    // A text by what it says, as in a bar chart.
    const key = term.termType === "Literal" ? `"${term.value}` : termKey(term);
    if (!nodes.has(key)) nodes.set(key, { key, term, text: textOf((names && row[names]) || term) });
    return key;
  };
  for (const row of result.rows as Record<string, Term>[]) {
    const from = nodeOf(row, fromColumn, fromNameColumn);
    const to = nodeOf(row, toColumn, toNameColumn);
    if (from === undefined || to === undefined) continue;
    const back = lines.get(JSON.stringify([to, from]));
    const isBack = back !== undefined && from !== to;
    const key = JSON.stringify([from, to]);
    let line = isBack ? back : lines.get(key);
    if (!line) {
      line = {
        key,
        from,
        to,
        forward: new Set(),
        backward: new Set(),
        isForward: false,
        isBackward: false,
      };
      lines.set(key, line);
    }
    line[isBack ? "isBackward" : "isForward"] = true;
    const relation = relationColumn && row[relationColumn];
    if (relation) line[isBack ? "backward" : "forward"].add(textOf(relation));
  }
  if (nodes.size > MAX_NODES || lines.size > MAX_LINES) {
    return {
      problem: "network-too-large",
      vars: { nodes: nodes.size, lines: lines.size, maxNodes: MAX_NODES, maxLines: MAX_LINES },
    };
  }
  return { nodes: [...nodes.values()], lines: [...lines.values()] };
}
