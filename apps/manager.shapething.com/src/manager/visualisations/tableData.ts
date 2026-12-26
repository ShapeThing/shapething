import type { Term } from "@rdfjs/types";
import { bestByLanguage, rdf, rdfs, sh, type BCP47 } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { columnTerm } from "./constructTable.ts";
import type { QueryColumn } from "./queryColumns.ts";
import type { QueryResult } from "./runQuery.ts";
import { columnsOfTable, removeNode, type Problem, type ShownColumn } from "./series.ts";
import type { TextOf } from "./termText.ts";

export const table = st("Table");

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
  found.forEach((row, index) => {
    // The renderer has rows in the order of their IRIs: this is that of the query.
    const subject = node(`row-${String(index).padStart(9, "0")}`);
    rows.addQuad(factory.quad(subject, rdf("type"), Row));
    columns.forEach(({ column }, index) => {
      const value = row[column];
      if (!value) return;
      rows.addQuad(factory.quad(subject, paths[index]!, value as Resource));
      if (value.termType !== "NamedNode" && value.termType !== "BlankNode") return;
      if (things.has(termKey(value))) return;
      things.set(termKey(value), value);
      const text = textOf(value);
      if (text !== value.value) {
        rows.addQuad(factory.quad(value, rdfs("label"), factory.literal(text)));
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

// Takes a query out of the columns of a table, and those only it filled with it.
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
}
