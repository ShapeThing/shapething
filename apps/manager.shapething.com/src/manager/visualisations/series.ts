import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import type { Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import type { QueryResult } from "./runQuery.ts";

// Why a chart can't be drawn: a message id.
export type Problem = { problem: string; vars?: Record<string, string | number> };

// The columns of a query's result a series draws, by the property that names each, such as valueColumn.
export type Columns = Record<string, string | undefined>;

// One st:series of a visualisation: a saved query, absent when it was deleted, and what to draw of it.
export type Series = { node: Resource; query: Resource | undefined; columns: Columns };

const COLUMN = /^http:\/\/shapething\.com\/(\w+Column)$/;

// A column by its name, also when it is written as a query writes a variable: ?name.
export const columnOf = (column: Term | undefined): string | undefined =>
  column?.value.trim().replace(/^[?$]/, "") || undefined;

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
