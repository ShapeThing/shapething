import { Localized } from "@fluent/react";
import { localName } from "@shapething/shacl-renderer";
import { use, useState, type CSSProperties, type ReactNode } from "react";
import type { Resource } from "../data-model/rdf.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { ChartFrame, ChartProblem, Legend, QueryName } from "./ChartFrame.tsx";
import {
  finest,
  formatTime,
  MAX_LINES,
  timeLines,
  timeTicks,
  valueTicks,
  type Line,
  type Precision,
} from "./timeSeriesData.ts";
import { useSeries } from "./useSeries.tsx";
import "./timeSeries.css";

// A line of the chart, of whichever query; `slot` is its colour.
type DrawnLine = { slot: number; name: ReactNode; line: Line };

const nameOf = ({ name }: Line): string | undefined =>
  name?.termType === "NamedNode" ? (localName(name) ?? name.value) : name?.value;

// A time series on its page: a line for each query, or for each thing its queries have numbers of.
export function TimeSeries({ term }: { term: Resource }) {
  const { enabled, running, again, count, drawn, problems } = useSeries(term, timeLines);
  if (!enabled) return null;
  const lines = drawn
    .flatMap(({ query, data }) =>
      data.lines.map((line) => {
        const own = nameOf(line);
        const name =
          own === undefined ? (
            <QueryName query={query} />
          ) : count > 1 ? (
            <>
              <QueryName query={query} />: {own}
            </>
          ) : (
            own
          );
        return { name, line };
      }),
    )
    .map((line, slot): DrawnLine => ({ ...line, slot }));
  const tooMany = lines.length > MAX_LINES;
  return (
    <ChartFrame
      running={running}
      again={again}
      legend={lines.length > 1 && !tooMany && <Legend items={lines} />}
      problems={
        tooMany
          ? [
              ...problems,
              <ChartProblem
                key="lines"
                id="time-series-too-many"
                vars={{ count: lines.length, max: MAX_LINES }}
              />,
            ]
          : problems
      }
    >
      {lines.length > 0 && !tooMany && (
        <Plot lines={lines} precision={finest(drawn.map(({ data }) => data.precision))} />
      )}
    </ChartFrame>
  );
}

function Plot({ lines, precision }: { lines: DrawnLine[]; precision: Precision }) {
  const language = use(InterfaceLanguageContext);
  const [pointed, setPointed] = useState<number>();
  const points = lines.flatMap(({ line }) => line.points);
  const times = [...new Set(points.map(({ at }) => at))].sort((a, b) => a - b);
  const from = times[0]!;
  const to = times.at(-1)!;
  const ticks = valueTicks(points.map(({ value }) => value));
  const low = ticks[0]!;
  const high = ticks.at(-1)!;
  // As fractions of the plot, from its left and its top. A single time is in the middle.
  const x = (at: number) => (to === from ? 0.5 : (at - from) / (to - from));
  const y = (value: number) => (high - value) / (high - low);
  const at = (left: number, top = 0) => ({ "--x": left, "--y": top }) as CSSProperties;
  const format = new Intl.NumberFormat(language);
  // What a time shows is asked for around it, halfway to the ones beside it.
  const edge = (index: number) =>
    index <= 0 ? 0 : index >= times.length ? 1 : (x(times[index - 1]!) + x(times[index]!)) / 2;
  const valueAt = (line: Line, time: number) => line.points.find((point) => point.at === time);

  return (
    <div className="st-time-series" onPointerLeave={() => setPointed(undefined)}>
      <div className="st-time-series__values" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} style={at(0, y(tick))}>
            {format.format(tick)}
          </span>
        ))}
      </div>
      <div className="st-time-series__plot" aria-hidden="true">
        {ticks.map((tick) => (
          <span
            key={tick}
            className="st-time-series__grid"
            data-zero={tick === 0 || undefined}
            style={at(0, y(tick))}
          />
        ))}
        <svg viewBox="0 0 1 1" preserveAspectRatio="none">
          {lines.map(({ slot, line }) => (
            <polyline
              key={slot}
              data-slot={slot % 8}
              points={line.points.map(({ at, value }) => `${x(at)},${y(value)}`).join(" ")}
            />
          ))}
        </svg>
        {lines.flatMap(({ slot, line }) =>
          line.points.map(({ at: time, value }) =>
            // Every point where there is room, else the one that is pointed at. One alone has no line.
            times.length <= 40 || time === pointed || line.points.length === 1 ? (
              <span
                key={`${slot} ${time}`}
                className="st-time-series__point"
                data-slot={slot % 8}
                data-pointed={time === pointed || undefined}
                style={at(x(time), y(value))}
              />
            ) : null,
          ),
        )}
        {pointed !== undefined && times.includes(pointed) && (
          <div
            className="st-time-series__tooltip"
            data-side={x(pointed) > 0.5 ? "start" : "end"}
            style={at(x(pointed))}
          >
            <div>
              <p>{formatTime(pointed, precision, language)}</p>
              <ul>
                {lines.map(({ slot, name, line }) => {
                  const point = valueAt(line, pointed);
                  return (
                    point && (
                      <li key={slot} data-slot={slot % 8}>
                        <strong>{format.format(point.value)}</strong>{" "}
                        {lines.length > 1 && <span>{name}</span>}
                      </li>
                    )
                  );
                })}
              </ul>
            </div>
          </div>
        )}
        {times.map((time, index) => (
          <span
            key={time}
            className="st-time-series__target"
            style={{ "--x": edge(index), "--end": edge(index + 1) } as CSSProperties}
            onPointerEnter={() => setPointed(time)}
            onPointerDown={() => setPointed(time)}
          />
        ))}
      </div>
      <div className="st-time-series__times" aria-hidden="true">
        {timeTicks(from, to, precision).map((tick) => (
          <span key={tick.at} style={at(x(tick.at))}>
            {formatTime(tick.at, tick.precision, language, true)}
          </span>
        ))}
      </div>
      {/* The same for who can't see or point at it. */}
      <table className="st-visually-hidden">
        <thead>
          <tr>
            <th scope="col">
              <Localized id="time-series-time" />
            </th>
            {lines.map(({ slot, name }) => (
              <th key={slot} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {times.map((time) => (
            <tr key={time}>
              <th scope="row">{formatTime(time, precision, language)}</th>
              {lines.map(({ slot, line }) => {
                const point = valueAt(line, time);
                return <td key={slot}>{point && format.format(point.value)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
