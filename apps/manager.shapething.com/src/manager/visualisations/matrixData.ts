import type { Term } from "@rdfjs/types";
import { termKey } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import type { QueryResult } from "./runQuery.ts";
import { checkedColumns, isProblem, type Columns, type Problem } from "./series.ts";
import type { TextOf } from "./termText.ts";
import { timeOf } from "./timeSeriesData.ts";
import { isNumber } from "./values.ts";

export const matrix = st("Matrix");

// More columns than this are not a matrix to read, and slow the page down.
export const MAX_COLUMNS = 60;

export type MatrixColumns = {
  rowColumn: string;
  rowNameColumn?: string;
  columnColumn: string;
  columnNameColumn?: string;
  valueColumn: string;
};

// The columns of the result a matrix draws, or what is wrong with them.
export function matrixColumns(result: QueryResult, columns: Columns): MatrixColumns | Problem {
  const checked = checkedColumns(result, columns, ["rowColumn", "columnColumn", "valueColumn"]);
  if (isProblem(checked)) return checked;
  if (!result.rows.some((row) => isNumber(row[checked.valueColumn]))) {
    return { problem: "chart-no-numbers" };
  }
  return checked;
}

// A row or column: what it is, and what it is called, by the query when that has a name for it.
export type Heading = { key: string; term: Term; text: string; language: string | undefined };
export type MatrixData = {
  rows: Heading[];
  columns: Heading[];
  // By the key of the row, then that of the column.
  cells: Map<string, Map<string, number>>;
  // The largest value, on either side of zero.
  most: number;
};

// The rows in the order of the query, the columns by name, or by time when they are dates: which one comes first in the result only
// says what the first row has. A row without a column is in it, with nothing in its cells.
export function matrixData(
  { rows: found }: QueryResult,
  { rowColumn, rowNameColumn, columnColumn, columnNameColumn, valueColumn }: MatrixColumns,
  language: string,
  textOf: TextOf,
): MatrixData | Problem {
  const rows = new Map<string, Heading>();
  const columns = new Map<string, Heading>();
  const cells: MatrixData["cells"] = new Map();
  let most = 0;
  const heading = (
    headings: Map<string, Heading>,
    row: Record<string, Term>,
    column: string,
    names: string | undefined,
  ) => {
    const term = row[column];
    if (!term) return undefined;
    // A text by what it says, as in a bar chart.
    const key = term.termType === "Literal" ? `"${term.value}` : termKey(term);
    let known = headings.get(key);
    if (!known) {
      const name = (names && row[names]) || term;
      known = {
        key,
        term,
        text: textOf(name),
        language: (name.termType === "Literal" && name.language) || undefined,
      };
      headings.set(key, known);
    }
    return known;
  };
  for (const row of found) {
    const rowHeading = heading(rows, row, rowColumn, rowNameColumn);
    const columnHeading = heading(columns, row, columnColumn, columnNameColumn);
    const term = row[valueColumn];
    const value = isNumber(term) ? Number(term!.value) : NaN;
    if (!rowHeading || !columnHeading || !Number.isFinite(value)) continue;
    let cellsOfRow = cells.get(rowHeading.key);
    if (!cellsOfRow) cells.set(rowHeading.key, (cellsOfRow = new Map()));
    // Adding them up or leaving one out would show a value no query found.
    if (cellsOfRow.has(columnHeading.key)) {
      return {
        problem: "matrix-cell-twice",
        vars: { row: rowHeading.text, column: columnHeading.text },
      };
    }
    cellsOfRow.set(columnHeading.key, value);
    most = Math.max(most, Math.abs(value));
  }
  if (columns.size > MAX_COLUMNS) {
    return { problem: "matrix-too-wide", vars: { count: columns.size, max: MAX_COLUMNS } };
  }
  const { compare } = new Intl.Collator(language, { numeric: true });
  const inOrder = (a: Heading, b: Heading) => {
    const [first, second] = columnNameColumn ? [] : [timeOf(a.term), timeOf(b.term)];
    return first && second ? first.at - second.at : compare(a.text, b.text);
  };
  return {
    rows: [...rows.values()],
    columns: [...columns.values()].sort(inOrder),
    cells,
    most,
  };
}
