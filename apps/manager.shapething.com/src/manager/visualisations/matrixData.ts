import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { columnNamed, labelOf, type Problem } from "./columns.ts";
import { isNumber } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";

export const matrix = st("Matrix");

// More columns than this are not a matrix to read, and slow the page down.
export const MAX_COLUMNS = 60;

type Settings = { rows?: string; columns?: string; values?: string };

// A matrix's saved query, absent when it was deleted, and the columns of its result it names.
export function matrixOf(store: RdfStore, term: Resource): Settings & { query?: Resource } {
  const column = (name: string) => columnNamed(store, term, name);
  return {
    query: store.getQuads(term, st("query"))[0]?.object as Resource | undefined,
    rows: column("rowColumn"),
    columns: column("columnColumn"),
    values: column("valueColumn"),
  };
}

// The result's columns a matrix draws: those it names, or else the first two that are neither numbers
// nor the labels of another, and the first with numbers. Or what is wrong.
export function matrixColumnsOf(
  { variables, rows }: QueryResult,
  settings: Settings,
): Required<Settings> | Problem {
  const named = [settings.rows, settings.columns, settings.values];
  for (const column of named) {
    if (column && !variables.includes(column)) {
      return { problem: "chart-no-column", vars: { column } };
    }
  }
  const hasNumbers = (variable: string) => rows.some((row) => isNumber(row[variable]));
  const values =
    settings.values ??
    variables.find((variable) => !named.includes(variable) && hasNumbers(variable));
  if (!values || !hasNumbers(values)) return { problem: "chart-no-numbers" };
  const labels = new Set(variables.map(labelOf));
  const free = variables.filter(
    (variable) => !named.includes(variable) && !labels.has(variable) && !hasNumbers(variable),
  );
  const across = settings.rows ?? free.shift();
  const down = settings.columns ?? free.shift();
  if (!across || !down) return { problem: "matrix-no-columns" };
  return { rows: across, columns: down, values };
}

// A row or column: what it is, and the text the query has for it.
export type Heading = { key: string; term: Term; label: Term | undefined };
export type MatrixData = {
  rows: Heading[];
  columns: Heading[];
  // By the key of the row, then that of the column.
  cells: Map<string, Map<string, number>>;
  // The largest value, on either side of zero.
  most: number;
};

export const headingText = ({ term, label }: Heading) => (label ?? term).value;

// The rows in the order of the query, the columns by name: which one comes first in the result only
// says what the first row has. A row without a column is in it, with nothing in its cells.
export function matrixData(
  { rows: found }: QueryResult,
  { rows: down, columns: across, values }: Required<Settings>,
  language: string,
): MatrixData | Problem {
  const rows = new Map<string, Heading>();
  const columns = new Map<string, Heading>();
  const cells: MatrixData["cells"] = new Map();
  let most = 0;
  const heading = (headings: Map<string, Heading>, row: Record<string, Term>, column: string) => {
    const term = row[column];
    if (!term) return undefined;
    // A text by what it says, as in a bar chart.
    const key = term.termType === "Literal" ? `"${term.value}` : termKey(term);
    let known = headings.get(key);
    if (!known) headings.set(key, (known = { key, term, label: row[labelOf(column)] }));
    return known;
  };
  for (const row of found) {
    const rowHeading = heading(rows, row, down);
    const columnHeading = heading(columns, row, across);
    const term = row[values];
    const value = isNumber(term) ? Number(term!.value) : NaN;
    if (!rowHeading || !columnHeading || !Number.isFinite(value)) continue;
    let cellsOfRow = cells.get(rowHeading.key);
    if (!cellsOfRow) cells.set(rowHeading.key, (cellsOfRow = new Map()));
    // Adding them up or leaving one out would show a value no query found.
    if (cellsOfRow.has(columnHeading.key)) {
      return {
        problem: "matrix-cell-twice",
        vars: { row: headingText(rowHeading), column: headingText(columnHeading) },
      };
    }
    cellsOfRow.set(columnHeading.key, value);
    most = Math.max(most, Math.abs(value));
  }
  if (columns.size > MAX_COLUMNS) {
    return { problem: "matrix-too-wide", vars: { count: columns.size, max: MAX_COLUMNS } };
  }
  const { compare } = new Intl.Collator(language, { numeric: true });
  return {
    rows: [...rows.values()],
    columns: [...columns.values()].sort((a, b) => compare(headingText(a), headingText(b))),
    cells,
    most,
  };
}
