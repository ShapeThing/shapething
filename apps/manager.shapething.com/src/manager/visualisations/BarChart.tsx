import { Localized } from "@fluent/react";
import { sh } from "@shapething/shacl-renderer";
import { use, useState, type CSSProperties } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { ChartFrame, ChartProblem, QueryName } from "./ChartFrame.tsx";
import { barsOf, columnsOf, scaleOf, seriesOf, type Columns } from "./chartData.ts";
import { prefixesOf, queryWithPrefixes } from "./queryWithPrefixes.ts";
import { IriLink, useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import { useQueryRuns } from "./useQueryRuns.ts";
import "./barChart.css";

const PAGE = 50;

// A series that can be drawn. `slot`: its place among all of the chart's, which its colour follows, so
// it keeps that when another one fails.
type Drawn = {
  slot: number;
  query: Resource;
  prefixes: Record<string, string>;
  result: QueryResult;
  columns: Columns;
};

// A bar chart on its page: what its queries find, as they are now, also when one is edited but not
// saved yet.
export function BarChart({ term }: { term: Resource }) {
  const { store } = useDataModel();
  const series = seriesOf(store, term).map((it) => {
    const text = it.query && store.getQuads(it.query, sh("select"))[0]?.object.value;
    return { ...it, text: it.query && text && queryWithPrefixes(store, it.query, text) };
  });
  // Once each: two series can draw two columns of one query.
  const texts = [...new Set(series.flatMap(({ text }) => text || []))];
  const { enabled, outcomes, running, again } = useQueryRuns(texts);
  if (!enabled) return null;

  const drawn: Drawn[] = [];
  const problems = series.flatMap(({ query, text, ...columnNames }, slot) => {
    const problem = (id: string, vars?: Record<string, string>) => [
      <ChartProblem key={slot} id={id} vars={vars} query={query} />,
    ];
    if (!query || !text) return problem("chart-no-query");
    const outcome = outcomes?.find((outcome) => outcome.query === text);
    // Still running for the first time, or since the query changed.
    if (!outcome) return [];
    if ("error" in outcome) return problem("query-failed", { error: outcome.error });
    // Nothing found is an empty chart, not a query without numbers.
    if (outcome.result.rows.length === 0) return [];
    const columns = columnsOf(outcome.result, columnNames);
    if ("problem" in columns) return problem(columns.problem, { column: columns.column ?? "" });
    drawn.push({
      slot,
      query,
      prefixes: prefixesOf(text),
      result: outcome.result,
      columns,
    });
    return [];
  });

  return (
    <ChartFrame
      running={running || (!outcomes && texts.length > 0)}
      again={again}
      legend={
        series.length > 1 && (
          <ul className="st-bar-chart__legend">
            {drawn.map(({ slot, query }) => (
              <li key={slot} data-slot={slot % 8}>
                <QueryName query={query} />
              </li>
            ))}
          </ul>
        )
      }
      problems={problems}
    >
      {drawn.length > 0 && <Plot series={drawn} />}
    </ChartFrame>
  );
}

function Plot({ series }: { series: Drawn[] }) {
  const language = use(InterfaceLanguageContext);
  const [shown, setShown] = useState(PAGE);
  const bars = barsOf(series.map(({ result: { rows }, columns }) => ({ rows, columns })));
  // Over all of them, so the bars keep their length when more are shown.
  const scale = scaleOf(bars);
  const visible = bars.slice(0, shown);
  const resolveLink = useTermLinks(
    visible.map(({ label }) => label),
    series[0]!.result.describe,
  );
  const prefixes = Object.assign({}, ...series.map(({ prefixes }) => prefixes));
  const format = new Intl.NumberFormat(language);
  return (
    <>
      <ul className="st-bar-chart__plot" style={{ "--zero": scale.zero } as CSSProperties}>
        {visible.map(({ key, label, values }) => (
          <li key={key}>
            <span
              className="st-bar-chart__label"
              lang={label?.termType === "Literal" ? label.language || undefined : undefined}
            >
              {label?.termType === "NamedNode" ? (
                <IriLink term={label} prefixes={prefixes} resolveLink={resolveLink} />
              ) : (
                (label?.value ?? "–")
              )}
            </span>
            <span className="st-bar-chart__bars">
              {values.map((value, index) => {
                if (value === undefined) return null;
                const { slot, query } = series[index]!;
                const { start, size } = scale.bar(value);
                return (
                  <span
                    key={slot}
                    className="st-bar-chart__bar"
                    data-slot={slot % 8}
                    data-negative={value < 0 || undefined}
                    style={{ "--start": start, "--size": size } as CSSProperties}
                  >
                    {series.length > 1 && (
                      <span className="st-visually-hidden">
                        <QueryName query={query} />:{" "}
                      </span>
                    )}
                    <span className="st-bar-chart__value">{format.format(value)}</span>
                  </span>
                );
              })}
            </span>
          </li>
        ))}
      </ul>
      {bars.length > shown && (
        <button
          type="button"
          className="st-button st-button-small"
          onClick={() => setShown(shown + PAGE)}
        >
          <Localized
            id="query-results-more"
            vars={{ count: Math.min(PAGE, bars.length - shown) }}
          />
        </button>
      )}
    </>
  );
}
