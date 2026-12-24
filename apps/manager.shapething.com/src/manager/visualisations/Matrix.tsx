import { Localized } from "@fluent/react";
import { use, useState, type CSSProperties } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { ChartFrame, ChartProblem } from "./ChartFrame.tsx";
import {
  headingText,
  matrixColumnsOf,
  matrixData,
  matrixOf,
  type Heading,
  type MatrixData,
} from "./matrixData.ts";
import { IriLink, useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import { useChartQuery } from "./useChartQuery.ts";
import "./matrix.css";

const PAGE = 50;

// A matrix on its page: what its query finds, a number for each pair of two things, as it is now,
// also when the query is edited but not saved yet.
export function Matrix({ term }: { term: Resource }) {
  const { store } = useDataModel();
  const language = use(InterfaceLanguageContext);
  const { query, ...settings } = matrixOf(store, term);
  const { enabled, running, again, result, prefixes, problem } = useChartQuery(query);
  if (!enabled) return null;

  const columns = result && matrixColumnsOf(result, settings);
  const data =
    result && columns && ("problem" in columns ? columns : matrixData(result, columns, language));
  const wrong = problem ?? (data && "problem" in data ? data : undefined);
  return (
    <ChartFrame
      running={running}
      again={again}
      problems={wrong ? [<ChartProblem key="problem" id={wrong.problem} vars={wrong.vars} />] : []}
    >
      {data && "cells" in data && (
        <Table data={data} describe={result.describe} prefixes={prefixes} />
      )}
    </ChartFrame>
  );
}

function Table({
  data: { rows, columns, cells, most },
  describe,
  prefixes,
}: {
  data: MatrixData;
  describe: QueryResult["describe"];
  prefixes: Record<string, string>;
}) {
  const language = use(InterfaceLanguageContext);
  const [shown, setShown] = useState(PAGE);
  const visible = rows.slice(0, shown);
  const resolveLink = useTermLinks(
    [...visible, ...columns].map(({ term }) => term),
    describe,
  );
  const format = new Intl.NumberFormat(language);
  const headingOf = ({ term, label }: Heading) => {
    const text = label ?? term;
    const lang = text.termType === "Literal" ? text.language || undefined : undefined;
    return (
      <span lang={lang}>
        {term.termType === "NamedNode" ? (
          <IriLink term={term} label={label?.value} prefixes={prefixes} resolveLink={resolveLink} />
        ) : (
          text.value
        )}
      </span>
    );
  };
  return (
    <>
      <div className="st-matrix">
        <table>
          <thead>
            <tr>
              <td />
              {columns.map((column) => (
                <th key={column.key} scope="col">
                  {headingOf(column)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.key}>
                <th scope="row">{headingOf(row)}</th>
                {columns.map((column) => {
                  const value = cells.get(row.key)?.get(column.key);
                  if (value === undefined) return <td key={column.key} />;
                  return (
                    <td
                      key={column.key}
                      title={`${headingText(row)} · ${headingText(column)}: ${format.format(value)}`}
                      data-negative={value < 0 || undefined}
                      style={{ "--strength": most ? Math.abs(value) / most : 0 } as CSSProperties}
                    >
                      {format.format(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > shown && (
        <button
          type="button"
          className="st-button st-button-small"
          onClick={() => setShown(shown + PAGE)}
        >
          <Localized
            id="query-results-more"
            vars={{ count: Math.min(PAGE, rows.length - shown) }}
          />
        </button>
      )}
    </>
  );
}
