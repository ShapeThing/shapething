import type { Term } from "@rdfjs/types";
import { rdfs } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import type { Resource } from "../data-model/rdf.ts";
import { listItems, st } from "../hierarchy/roles.ts";
import type { QueryResult } from "./runQuery.ts";

// Why a chart can't be drawn: a message id.
export type Problem = { problem: string; vars?: Record<string, string | number> };

// The columns of a query's result a series draws, by the property that names each, such as valueColumn.
export type Columns = Record<string, string | undefined>;

// A column of a table, in its st:columns, and its headings (rdfs:label): it has any number of them, where
// what goes where in a chart is said by a property for each.
export type ShownColumn = { node: Resource; column: string; labels: Term[] };

// One st:series of a visualisation: a saved query, absent when it was deleted, and what to draw of it.
export type Series = {
  node: Resource;
  query: Resource | undefined;
  columns: Columns;
  shown: ShownColumn[];
};

const COLUMN = /^http:\/\/shapething\.com\/(\w+Column)$/;

// A column by its name, also when it is written as a query writes a variable: ?name.
export const columnOf = (column: Term | undefined): string | undefined =>
  column?.value.trim().replace(/^[?$]/, "") || undefined;

// Each column once, as a table is edited by their names.
export function shownColumns(store: RdfStore, series: Resource): ShownColumn[] {
  const list = store.getQuads(series, st("columns"))[0]?.object;
  const shown = new Map<string, ShownColumn>();
  for (const item of list ? listItems(store, list) : []) {
    const node = item as Resource;
    const column = columnOf(store.getQuads(node, st("column"))[0]?.object);
    if (!column || shown.has(column)) continue;
    const labels = store.getQuads(node, rdfs("label")).map(({ object }) => object);
    shown.set(column, { node, column, labels });
  }
  return [...shown.values()];
}

export const seriesOf = (store: RdfStore, visualisation: Resource): Series[] =>
  store.getQuads(visualisation, st("series")).map(({ object }) => {
    const node = object as Resource;
    const columns: Columns = {};
    for (const { predicate, object: column } of store.getQuads(node)) {
      const name = COLUMN.exec(predicate.value)?.[1];
      if (name) columns[name] = columnOf(column);
    }
    return {
      node,
      query: store.getQuads(node, st("query"))[0]?.object as Resource | undefined,
      columns,
      shown: shownColumns(store, node),
    };
  });

// The columns when the result has them all, and there is one for each of `needed`; or what is wrong.
export function checkedColumns<Needed extends string>(
  { variables }: Pick<QueryResult, "variables">,
  columns: Columns,
  needed: Needed[],
): (Columns & Record<Needed, string>) | Problem {
  if (needed.some((name) => !columns[name])) return { problem: "chart-not-mapped" };
  for (const column of Object.values(columns)) {
    if (column && !variables.includes(column)) {
      return { problem: "chart-no-column", vars: { column } };
    }
  }
  return columns as Columns & Record<Needed, string>;
}

export const isProblem = (value: object): value is Problem =>
  "problem" in value && typeof value.problem === "string";
