import type { Term } from "@rdfjs/types";
import { bestByLanguage, rdf, rdfs, sh, type BCP47 } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { columnTerm } from "./constructTable.ts";
import type { QueryColumn } from "./queryColumns.ts";
import type { QueryResult } from "./runQuery.ts";
import { columnsOfTable, mergeOf, removeNode, type Problem, type ShownColumn } from "./series.ts";
import type { TextOf } from "./termText.ts";

export const table = st("Table");

// When the rows of a table are merged (tableQuery), the variable that says which query a row is of, and the
// one for the value it is merged on.
export const QUERY = "table_query";
export const MERGE = "table_merge";

// A column of the result, what the query calls it, and its heading when it has one of its own.
export type TableColumns = { columns: { column: string; name: string; label?: string }[] };

// The columns of the result a table shows, or what is wrong with them.
export function tableColumns(
  { variables }: Pick<QueryResult, "variables">,
  shown: ShownColumn[],
  languages: BCP47[],
): TableColumns | Problem {
  if (shown.length === 0) return { problem: "chart-not-mapped" };
  const gone = shown.find(({ column }) => !variables.includes(column));
  if (gone) return { problem: "chart-no-column", vars: { column: gone.column } };
  return {
    columns: shown.map(({ column, name, labels }) => ({
      column,
      name,
      label: (bestByLanguage(labels, languages) ?? labels[0])?.value,
    })),
  };
}

const node = (name: string) => factory.namedNode(`urn:manager:table:${name}`);
const Row = node("Row");
export const rowShape = node("shape");

// The rows with those of different queries that are merged on the same value (MERGE) as one, at the place of
// the first. Two of the same query stay apart, each with what the other queries have a single row for:
// nothing says which rows belong together when several queries have more. A cell has the values of all
// queries that fill it.
export function mergeRows(rows: QueryResult["rows"]): Record<string, Term[]>[] {
  const groups = new Map<string | number, Map<string, QueryResult["rows"]>>();
  rows.forEach((row, index) => {
    // One without a value is not known to be about the same as another.
    const id = row[MERGE] ? termKey(row[MERGE]) : index;
    const queries = groups.get(id) ?? new Map<string, QueryResult["rows"]>();
    groups.set(id, queries);
    const query = row[QUERY]?.value ?? "";
    queries.set(query, [...(queries.get(query) ?? []), row]);
  });
  return [...groups.values()].flatMap((queries) => {
    const parts = [...queries.values()];
    const single = parts.filter(({ length }) => length === 1).flat();
    const several = parts.filter(({ length }) => length > 1).flat();
    return several.length > 0 ? several.map((row) => cellsOf([row, ...single])) : [cellsOf(single)];
  });
}

function cellsOf(rows: QueryResult["rows"]): Record<string, Term[]> {
  const cells: Record<string, Term[]> = {};
  for (const [column, value] of rows.flatMap((row) => Object.entries(row))) {
    const values = (cells[column] ??= []);
    if (!values.some((other) => other.equals(value))) values.push(value);
  }
  return cells;
}

export type TableData = { shapes: RdfStore; rows: RdfStore; things: Term[] };

// The rows as things the renderer's table can show, and the shape it does that by: a property for each
// column, whose viewer follows from its values. `headingOf`: what a column without a heading is called.
export function tableData(
  { rows: found }: Pick<QueryResult, "rows">,
  { columns }: TableColumns,
  textOf: TextOf,
  headingOf: (column: string) => string,
): TableData {
  const shapes = RdfStore.createDefault();
  const paths = columns.map((_, index) => node(`column-${index}`));
  shapes.addQuad(factory.quad(rowShape, rdf("type"), sh("NodeShape")));
  shapes.addQuad(factory.quad(rowShape, sh("targetClass"), Row));
  columns.forEach(({ name, label }, index) => {
    const property = node(`property-${index}`);
    const heading = factory.literal(label ?? headingOf(name));
    shapes.addQuad(factory.quad(rowShape, sh("property"), property));
    shapes.addQuad(factory.quad(property, sh("path"), paths[index]!));
    shapes.addQuad(factory.quad(property, sh("name"), heading));
    shapes.addQuad(factory.quad(property, sh("order"), factory.literal(String(index))));
  });

  const rows = RdfStore.createDefault();
  const things = new Map<string, Term>();
  mergeRows(found).forEach((row, index) => {
    // The renderer has rows in the order of their IRIs: this is that of the query.
    const subject = node(`row-${String(index).padStart(9, "0")}`);
    rows.addQuad(factory.quad(subject, rdf("type"), Row));
    columns.forEach(({ column }, index) => {
      for (const value of row[column] ?? []) {
        rows.addQuad(factory.quad(subject, paths[index]!, value as Resource));
        if (value.termType !== "NamedNode" && value.termType !== "BlankNode") continue;
        if (things.has(termKey(value))) continue;
        things.set(termKey(value), value);
        const text = textOf(value);
        if (text !== value.value) {
          rows.addQuad(factory.quad(value, rdfs("label"), factory.literal(text)));
        }
      }
    });
  });
  return { shapes, rows, things: [...things.values()] };
}

// The columns a table of a query starts with: all, but for the names of things that are in it themselves,
// as a thing is shown by its name.
export function firstColumns(columns: QueryColumn[]): string[] {
  const things = new Set(
    columns
      .filter(
        ({ values }) =>
          values.length > 0 && values.every(({ termType }) => termType === "NamedNode"),
      )
      .map(({ name }) => name),
  );
  return columns.filter(({ names }) => !(names && things.has(names))).map(({ name }) => name);
}

// Has a table show `columns`, in that order: st:columns, a list. What is said of one it no longer has goes.
export function writeColumns(store: RdfStore, series: Resource, columns: Resource[]) {
  const had = columnsOfTable(store, series);
  for (const quad of store.getQuads(series, st("columns"))) {
    store.removeQuad(quad);
    for (let cell = quad.object as Resource; !cell.equals(rdf("nil"));) {
      const [rest] = store.getQuads(cell, rdf("rest"));
      for (const part of store.getQuads(cell)) store.removeQuad(part);
      if (!rest) break;
      cell = rest.object as Resource;
    }
  }
  for (const { node } of had) {
    if (!columns.some((column) => column.equals(node))) removeNode(store, node);
  }
  if (columns.length === 0) return;
  let list: Resource = rdf("nil");
  for (const column of [...columns].reverse()) {
    const cell = factory.blankNode();
    store.addQuad(factory.quad(cell, rdf("first"), column));
    store.addQuad(factory.quad(cell, rdf("rest"), list));
    list = cell;
  }
  store.addQuad(factory.quad(series, st("columns"), list));
}

// Has a query fill a column of a table with one of its own, or with none.
export function bindColumn(
  store: RdfStore,
  column: Resource,
  query: Resource,
  name: string | undefined,
) {
  for (const quad of store.getQuads(column, st("binding"))) {
    const binding = quad.object as Resource;
    if (store.countQuads(binding, st("query"), query, null) === 0) continue;
    store.removeQuad(quad);
    removeNode(store, binding);
  }
  if (!name) return;
  const binding = factory.blankNode();
  store.addQuad(factory.quad(column, st("binding"), binding));
  store.addQuad(factory.quad(binding, st("query"), query));
  store.addQuad(factory.quad(binding, st("column"), columnTerm(name) as Resource));
}

// Has the rows of a query be merged with those of others on one of its columns, or on none.
export function bindMerge(
  store: RdfStore,
  series: Resource,
  query: Resource,
  name: string | undefined,
) {
  const node = mergeOf(store, series)?.node ?? factory.blankNode();
  bindColumn(store, node, query, name);
  const merge = factory.quad(series, st("mergeOn"), node);
  if (store.countQuads(node, st("binding")) > 0) store.addQuad(merge);
  else store.removeQuad(merge);
}

// Gives a query that was just picked its columns: those another query fills with one of the same name, and
// for what is left new ones.
export function fillColumns(
  store: RdfStore,
  series: Resource,
  query: Resource,
  columns: QueryColumn[],
) {
  const had = columnsOfTable(store, series);
  const nodes = had.map(({ node }) => node);
  for (const name of firstColumns(columns)) {
    let node = had.find(({ bindings }) => bindings.some(({ column }) => column === name))?.node;
    if (!node) nodes.push((node = factory.blankNode()));
    bindColumn(store, node, query, name);
  }
  writeColumns(store, series, nodes);
}

// Takes a query out of the columns of a table, and those only it filled with it, and out of what its rows
// are merged on.
export function unbindQuery(store: RdfStore, series: Resource, query: Resource) {
  const kept = columnsOfTable(store, series).filter(
    ({ bindings }) =>
      bindings.length === 0 || bindings.some((binding) => !binding.query.equals(query)),
  );
  writeColumns(
    store,
    series,
    kept.map(({ node }) => node),
  );
  for (const { node } of kept) bindColumn(store, node, query, undefined);
  bindMerge(store, series, query, undefined);
}
