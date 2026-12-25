import type { Term } from "@rdfjs/types";
import { bestByLanguage, rdf, rdfs, sh, type BCP47 } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { columnTerm, SUBJECT } from "./constructTable.ts";
import type { QueryColumn } from "./queryColumns.ts";
import type { QueryResult } from "./runQuery.ts";
import { shownColumns, type Problem, type ShownColumn } from "./series.ts";
import type { TextOf } from "./termText.ts";

export const table = st("Table");

// A column of the result, and its heading when it has one of its own.
export type TableColumns = { columns: { column: string; label?: string }[] };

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
    columns: shown.map(({ column, labels }) => ({
      column,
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
  { variables, rows: found }: Pick<QueryResult, "variables" | "rows">,
  { columns }: TableColumns,
  textOf: TextOf,
  headingOf: (column: string) => string,
): TableData {
  const shapes = RdfStore.createDefault();
  const paths = columns.map((_, index) => node(`column-${index}`));
  shapes.addQuad(factory.quad(rowShape, rdf("type"), sh("NodeShape")));
  shapes.addQuad(factory.quad(rowShape, sh("targetClass"), Row));
  columns.forEach(({ column, label }, index) => {
    const property = node(`property-${index}`);
    const heading = factory.literal(label ?? headingOf(column));
    shapes.addQuad(factory.quad(rowShape, sh("property"), property));
    shapes.addQuad(factory.quad(property, sh("path"), paths[index]!));
    shapes.addQuad(factory.quad(property, sh("name"), heading));
    shapes.addQuad(factory.quad(property, sh("order"), factory.literal(String(index))));
  });

  const rows = RdfStore.createDefault();
  const things = new Map<string, Term>();
  // A CONSTRUCT query has a row for each thing, however many values that has; a SELECT query says itself
  // what its rows are, also when two are the same.
  const bySubject = variables.includes(SUBJECT);
  const known = new Map<string, Resource>();
  found.forEach((row, index) => {
    const key = bySubject && row[SUBJECT] ? termKey(row[SUBJECT]) : String(index);
    let subject = known.get(key);
    if (!subject) {
      // The renderer has rows in the order of their IRIs: this is that of the query.
      known.set(key, (subject = node(`row-${String(index).padStart(9, "0")}`)));
      rows.addQuad(factory.quad(subject, rdf("type"), Row));
    }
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
// as a thing is shown by its name; and for the subjects of a CONSTRUCT query without an IRI.
export function firstColumns(columns: QueryColumn[]): string[] {
  const isThing = ({ values }: QueryColumn) =>
    values.length > 0 && values.every(({ termType }) => termType === "NamedNode");
  const things = new Set(columns.filter(isThing).map(({ name }) => name));
  const first = columns.filter(
    ({ name, names }) => !(names && things.has(names)) && (name !== SUBJECT || things.has(name)),
  );
  return (first.length > 0 ? first : columns).map(({ name }) => name);
}

// All columns there are to choose from, in the order of the form. That is `order`, how they were there
// before, so one that is unchecked stays where it is; with those that are shown in their own order.
export function orderedColumns(order: string[], shown: string[], all: string[]): string[] {
  const known = [...new Set([...order, ...shown, ...all])].filter(
    (name) => shown.includes(name) || all.includes(name),
  );
  let next = 0;
  return known.map((name) => (shown.includes(name) ? shown[next++]! : name));
}

// Has a table show `names`, in that order: st:columns, a list. Those it had keep their headings.
export function showColumns(store: RdfStore, series: Resource, names: string[]) {
  const had = new Map(shownColumns(store, series).map(({ node, column }) => [column, node]));
  for (const quad of store.getQuads(series, st("columns"))) {
    store.removeQuad(quad);
    for (let cell = quad.object as Resource; !cell.equals(rdf("nil"));) {
      const [rest] = store.getQuads(cell, rdf("rest"));
      for (const part of store.getQuads(cell)) store.removeQuad(part);
      if (!rest) break;
      cell = rest.object as Resource;
    }
  }
  for (const [name, item] of had) {
    if (names.includes(name)) continue;
    for (const quad of store.getQuads(item)) store.removeQuad(quad);
  }
  if (names.length === 0) return;
  let list: Resource = rdf("nil");
  for (const name of [...names].reverse()) {
    let item = had.get(name);
    if (!item) {
      item = factory.blankNode();
      store.addQuad(factory.quad(item, st("column"), columnTerm(name) as Resource));
    }
    const cell = factory.blankNode();
    store.addQuad(factory.quad(cell, rdf("first"), item));
    store.addQuad(factory.quad(cell, rdf("rest"), list));
    list = cell;
  }
  store.addQuad(factory.quad(series, st("columns"), list));
}
