import { Localized } from "@fluent/react";
import { use, useState, type CSSProperties } from "react";
import type { Resource } from "../data-model/rdf.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { barColumns, barsOf, scaleOf, type BarColumns } from "./chartData.ts";
import { ChartFrame, Legend, SeriesName } from "./ChartFrame.tsx";
import { IriLink, useTermLinks } from "./resultTerms.tsx";
import type { TextOf } from "./termText.ts";
import { useSeries, type DrawnSeries } from "./useSeries.tsx";
import "./barChart.css";

const PAGE = 50;

// A bar chart on its page.
export function BarChart({ term }: { term: Resource }) {
  const { enabled, running, again, count, drawn, problems, textOf } = useSeries(term, barColumns);
  if (!enabled) return null;
  return (
    <ChartFrame
      running={running}
      again={again}
      legend={
        count > 1 && (
          <Legend
            items={drawn.map(({ slot, query, column }) => ({
              slot,
              name: <SeriesName query={query} column={column} />,
            }))}
          />
        )
      }
      problems={problems}
    >
      {drawn.length > 0 && <Plot series={drawn} textOf={textOf} />}
    </ChartFrame>
  );
}

function Plot({ series, textOf }: { series: DrawnSeries<BarColumns>[]; textOf: TextOf }) {
  const language = use(InterfaceLanguageContext);
  const [shown, setShown] = useState(PAGE);
  const bars = barsOf(series.map(({ result: { rows }, data }) => ({ rows, columns: data })));
  // Over all of them, so the bars keep their length when more are shown.
  const scale = scaleOf(bars);
  const visible = bars.slice(0, shown);
  const resolveLink = useTermLinks(
    visible.map(({ label }) => label),
    series[0]!.result.describe,
  );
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
                <IriLink term={label} label={textOf(label)} resolveLink={resolveLink} />
              ) : (
                (label && textOf(label)) || "–"
              )}
            </span>
            <span className="st-bar-chart__bars">
              {values.map((value, index) => {
                if (value === undefined) return null;
                const { slot, query, column } = series[index]!;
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
                        <SeriesName query={query} column={column} />:{" "}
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
