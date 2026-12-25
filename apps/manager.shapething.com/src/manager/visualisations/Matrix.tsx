import { Localized } from "@fluent/react";
import { use, useState, type CSSProperties } from "react";
import type { Resource } from "../data-model/rdf.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { ChartFrame } from "./ChartFrame.tsx";
import {
  headingText,
  matrixColumns,
  matrixData,
  type Heading,
  type MatrixData,
} from "./matrixData.ts";
import { IriLink, useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import { isProblem } from "./series.ts";
import { useSeries } from "./useSeries.tsx";
import "./matrix.css";

const PAGE = 50;

// A matrix on its page: what its query finds, a number for each pair of two things.
export function Matrix({ term }: { term: Resource }) {
  const language = use(InterfaceLanguageContext);
  const { enabled, running, again, drawn, problems } = useSeries(term, (result, columns) => {
    const checked = matrixColumns(result, columns);
    return isProblem(checked) ? checked : matrixData(result, checked, language);
  });
  if (!enabled) return null;
  const [found] = drawn;
  return (
    <ChartFrame running={running} again={again} problems={problems}>
      {found && (
        <Table data={found.data} describe={found.result.describe} prefixes={found.prefixes} />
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
