import type { Quad_Subject, Term } from "@rdfjs/types";
import { rdfs } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import type { Resource } from "../data-model/rdf.ts";
import { listItems, st } from "../hierarchy/roles.ts";
import type { QueryResult } from "./runQuery.ts";

// Why a chart can't be drawn: a message id.
export type Problem = { problem: string; vars?: Record<string, string | number> };

// The columns of a query's result a series draws, by the property that names each, such as valueColumn.
export type Columns = Record<string, string | undefined>;

// A column of a table, in its st:columns: its headings (rdfs:label), and which column of each query fills it.
export type TableColumn = { node: Resource; labels: Term[]; bindings: Binding[] };

// A column of a query, in an st:binding.
export type Binding = { node: Resource; query: Resource; column: string };

// A column of a table that a query fills: with its `column`, which is called `name` in the query itself.
// `index`: its place in the table.
export type ShownColumn = { index: number; column: string; name: string; labels: Term[] };

// A query of a visualisation, absent when it was deleted, and what to draw of it. The st:series of a chart
// has one, that of a table any number.
export type Series = {
  node: Resource;
  query: Resource | undefined;
  columns: Columns;
  shown: ShownColumn[];
  // Of a table: the column whose value says which rows of the other queries are about the same.
  mergeColumn: string | undefined;
};

const COLUMN = /^http:\/\/shapething\.com\/(\w+Column)$/;

// A column by its name, also when it is written as a query writes a variable: ?name.
export const columnOf = (column: Term | undefined): string | undefined =>
  column?.value.trim().replace(/^[?$]/, "") || undefined;

// What is bound to a node, such as a column of a table: one column of each query at most.
function bindingsOf(store: RdfStore, node: Resource): Binding[] {
  const bindings = new Map<string, Binding>();
  for (const { object } of store.getQuads(node, st("binding"))) {
    const binding = object as Resource;
    const query = store.getQuads(binding, st("query"))[0]?.object as Resource | undefined;
    const column = columnOf(store.getQuads(binding, st("column"))[0]?.object);
    if (query && column) bindings.set(query.value, { node: binding, query, column });
  }
  return [...bindings.values()];
}

// The columns of a table in their order.
export function columnsOfTable(store: RdfStore, series: Resource): TableColumn[] {
  const list = store.getQuads(series, st("columns"))[0]?.object;
  return (list ? listItems(store, list) : []).map((item) => {
    const node = item as Resource;
    return {
      node,
      labels: store.getQuads(node, rdfs("label")).map(({ object }) => object),
      bindings: bindingsOf(store, node),
    };
  });
}

// What the rows of a table are merged on (st:mergeOn): a column of each query. Rows of different queries
// with the same value in those are one row.
export function mergeOf(
  store: RdfStore,
  series: Resource,
): { node: Resource; bindings: Binding[] } | undefined {
  const node = store.getQuads(series, st("mergeOn"))[0]?.object as Resource | undefined;
  return node && { node, bindings: bindingsOf(store, node) };
}

export const queriesOf = (store: RdfStore, series: Resource): Resource[] =>
  store.getQuads(series, st("query")).map(({ object }) => object as Resource);

export const seriesOf = (store: RdfStore, visualisation: Resource): Series[] =>
  store.getQuads(visualisation, st("series")).flatMap(({ object }) => {
    const node = object as Resource;
    const columns: Columns = {};
    for (const { predicate, object: column } of store.getQuads(node)) {
      const name = COLUMN.exec(predicate.value)?.[1];
      if (name) columns[name] = columnOf(column);
    }
    const inTable = columnsOfTable(store, node);
    const merge = mergeOf(store, node)?.bindings ?? [];
    const queries = queriesOf(store, node);
    return (queries.length > 0 ? queries : [undefined]).map((query) => ({
      node,
      query,
      columns,
      shown: inTable.flatMap(({ labels, bindings }, index) => {
        const column = bindings.find((binding) => query && binding.query.equals(query))?.column;
        return column ? [{ index, column, name: column, labels }] : [];
      }),
      mergeColumn: merge.find((binding) => query && binding.query.equals(query))?.column,
    }));
  });

// All that is said about a node, and about the blank nodes below it, such as a list.
export function removeNode(store: RdfStore, node: Quad_Subject) {
  for (const quad of store.getQuads(node)) {
    store.removeQuad(quad);
    if (quad.object.termType === "BlankNode") removeNode(store, quad.object);
  }
}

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
