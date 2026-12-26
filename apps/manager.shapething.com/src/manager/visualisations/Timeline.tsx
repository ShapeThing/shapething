import { Localized } from "@fluent/react";
import type { Term } from "@rdfjs/types";
import { use, useState, type CSSProperties } from "react";
import type { Resource } from "../data-model/rdf.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { ChartFrame, ChartProblem } from "./ChartFrame.tsx";
import { IriLink, useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import type { TextOf } from "./termText.ts";
import { firstPeriods, timelineData, type Period, type TimelineData } from "./timelineData.ts";
import { formatTime, timeTicks } from "./timeSeriesData.ts";
import { useSeries } from "./useSeries.tsx";
import "./timeline.css";

const PAGE = 50;

// The start of today where the reader is, as timeOf has a date.
const today = () => {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
};

// A timeline on its page: a bar from start to end for each row its query finds.
export function Timeline({ term }: { term: Resource }) {
  const { enabled, running, again, drawn, problems, textOf } = useSeries(term, (result, columns) =>
    timelineData(result, columns, today()),
  );
  if (!enabled) return null;
  const [found] = drawn;
  const backwards = found?.data.backwards;
  return (
    <ChartFrame
      running={running}
      again={again}
      problems={
        backwards
          ? [
              ...problems,
              <ChartProblem
                key="backwards"
                id="timeline-backwards"
                vars={{ count: backwards }}
                isNote
              />,
            ]
          : problems
      }
    >
      {found && found.data.lanes.length > 0 && (
        <Plot data={found.data} describe={found.result.describe} textOf={textOf} />
      )}
    </ChartFrame>
  );
}

function Plot({
  data: { lanes, from, to, precision },
  describe,
  textOf,
}: {
  data: TimelineData;
  describe: QueryResult["describe"];
  textOf: TextOf;
}) {
  const language = use(InterfaceLanguageContext);
  const [shown, setShown] = useState(PAGE);
  const visible = firstPeriods(lanes, shown);
  const resolveLink = useTermLinks(
    visible.flatMap(({ name, periods }) => [name, ...periods.map(({ thing }) => thing)]),
    describe,
  );
  // As fractions of the whole time, also of what is not shown yet, so the bars stay where they are.
  const x = (at: number) => (at - from) / (to - from || 1);
  const ticks = timeTicks(from, to, precision);
  const count = lanes.reduce((sum, { periods }) => sum + periods.length, 0);
  const isGrouped = lanes.some(({ name }) => name);

  const named = (term: Term | undefined, thing: Term | undefined) => {
    const text = (term && textOf(term)) || "–";
    return thing?.termType === "NamedNode" ? (
      <IriLink term={thing} label={text} resolveLink={resolveLink} />
    ) : (
      text
    );
  };
  const periodOf = ({ start, end, isOngoing }: Period) => {
    // Short months, so it is one line; but a short time of the day has no year.
    const written = ({ at, precision }: Period["start"]) =>
      formatTime(at, precision, language, precision !== "minute");
    const first = written(start);
    if (isOngoing) return <Localized id="timeline-ongoing" vars={{ start: first }} />;
    const last = end && written(end);
    return last && last !== first ? `${first} – ${last}` : first;
  };

  return (
    <>
      <div
        className="st-timeline"
        style={
          {
            "--grid": ticks.map(({ at }) => `var(--grid-line) ${x(at) * 100}% 0`).join(", "),
          } as CSSProperties
        }
      >
        <div className="st-timeline__times" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick.at} style={{ "--x": x(tick.at) } as CSSProperties}>
              {formatTime(tick.at, tick.precision, language, true)}
            </span>
          ))}
        </div>
        {visible.map(({ key, name, periods }) => (
          <section key={key} className="st-timeline__lane">
            {isGrouped && <h4>{named(name, name)}</h4>}
            <ul>
              {periods.map((period) => (
                <li key={period.key}>
                  <span className="st-timeline__title">{named(period.title, period.thing)}</span>
                  <span className="st-timeline__period">{periodOf(period)}</span>
                  <span className="st-timeline__track">
                    <span
                      className="st-timeline__bar"
                      data-ongoing={period.isOngoing || undefined}
                      style={
                        {
                          "--start": x(period.from),
                          "--size": x(period.to) - x(period.from),
                        } as CSSProperties
                      }
                    />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {count > shown && (
        <button
          type="button"
          className="st-button st-button-small"
          onClick={() => setShown(shown + PAGE)}
        >
          <Localized id="query-results-more" vars={{ count: Math.min(PAGE, count - shown) }} />
        </button>
      )}
    </>
  );
}
