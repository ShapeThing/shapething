import { Localized, useLocalization } from "@fluent/react";
import { localName } from "@shapething/shacl-renderer";
import {
  use,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { Resource } from "../data-model/rdf.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { ChartFrame, ChartProblem, Legend, SeriesName } from "./ChartFrame.tsx";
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
  const named = drawn.flatMap(({ slot, query, column, data }) =>
    data.lines.map((line) => {
      const own = nameOf(line);
      const series = <SeriesName query={query} column={column} />;
      const name =
        own === undefined ? (
          series
        ) : count > 1 ? (
          <>
            {series}: {own}
          </>
        ) : (
          own
        );
      return { series: slot, name, line };
    }),
  );
  // A series that can't be drawn keeps a colour free, so the others keep theirs, if there are enough.
  const missing = Array.from({ length: count }, (_, slot) => slot).filter(
    (slot) => !drawn.some((each) => each.slot === slot),
  );
  const isRoom = named.length + missing.length <= MAX_LINES;
  const lines = named.map(({ series, ...line }, index): DrawnLine => ({
    ...line,
    slot: index + (isRoom ? missing.filter((slot) => slot < series).length : 0),
  }));
  const tooMany = lines.length > MAX_LINES;
  return (
    <ChartFrame
      running={running}
      again={again}
      legend={
        lines.length > 0 && (lines.length > 1 || count > 1) && !tooMany && <Legend items={lines} />
      }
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
  const { l10n } = useLocalization();
  const language = use(InterfaceLanguageContext);
  const [pointed, setPointed] = useState<number>();
  // All but what is pointed at: that changes with every move, and this can be thousands of points.
  const { times, x, y, valuesAt, format, plot, axes, table } = useMemo(
    () => drawPlot(lines, precision, language),
    [lines, precision, language],
  );
  const at = pointed !== undefined && times.includes(pointed) ? pointed : undefined;
  const values = at === undefined ? [] : valuesAt(at);

  const pointAt = ({ clientX, currentTarget }: PointerEvent<HTMLElement>) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    setPointed(nearest(times, x, (clientX - left) / width));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const index = at === undefined ? times.length - 1 : times.indexOf(at);
    const next = {
      ArrowLeft: Math.max(0, index - 1),
      ArrowRight: Math.min(times.length - 1, index + 1),
      Home: 0,
      End: times.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPointed(times[next]);
  };

  return (
    <div className="st-time-series">
      {axes.values}
      <div
        className="st-time-series__plot"
        // Moves through the times, as a slider does.
        role="slider"
        tabIndex={0}
        aria-label={l10n.getString("time-series-time")}
        aria-valuemin={0}
        aria-valuemax={times.length - 1}
        aria-valuenow={at === undefined ? times.length - 1 : times.indexOf(at)}
        aria-valuetext={
          at === undefined
            ? undefined
            : `${formatTime(at, precision, language)}: ${values.map(({ value }) => format(value)).join(", ")}`
        }
        onKeyDown={onKeyDown}
        onFocus={() => setPointed((pointed) => pointed ?? times.at(-1))}
        onBlur={() => setPointed(undefined)}
        onPointerMove={pointAt}
        onPointerDown={pointAt}
        onPointerLeave={() => setPointed(undefined)}
      >
        {plot}
        {at !== undefined && (
          <>
            {values.map(({ slot, value }) => (
              <span
                key={slot}
                className="st-time-series__point"
                data-slot={slot % 8}
                data-pointed
                style={place(x(at), y(value))}
              />
            ))}
            <div
              className="st-time-series__tooltip"
              data-side={x(at) > 0.5 ? "start" : "end"}
              style={place(x(at))}
            >
              <div>
                <p>{formatTime(at, precision, language)}</p>
                <ul>
                  {values.map(({ slot, name, value }) => (
                    <li key={slot} data-slot={slot % 8}>
                      <strong>{format(value)}</strong> {lines.length > 1 && <span>{name}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </div>
      {axes.times}
      {table}
    </div>
  );
}

const place = (left: number, top = 0) => ({ "--x": left, "--y": top }) as CSSProperties;

// The time closest to a place in the plot. `times` is in order.
function nearest(times: number[], x: (time: number) => number, left: number): number {
  let low = 0;
  let high = times.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (x(times[middle]!) < left) low = middle;
    else high = middle;
  }
  return left - x(times[low]!) < x(times[high]!) - left ? times[low]! : times[high]!;
}

function drawPlot(lines: DrawnLine[], precision: Precision, language: string) {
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
  const { format } = new Intl.NumberFormat(language);
  const byTime = lines.map(({ line }) => new Map(line.points.map(({ at, value }) => [at, value])));
  const valuesAt = (time: number) =>
    lines.flatMap(({ slot, name }, index) => {
      const value = byTime[index]!.get(time);
      return value === undefined ? [] : [{ slot, name, value }];
    });

  const plot = (
    <>
      {ticks.map((tick) => (
        <span
          key={tick}
          className="st-time-series__grid"
          data-zero={tick === 0 || undefined}
          style={place(0, y(tick))}
        />
      ))}
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        {lines.map(({ slot, line }) => (
          <polyline
            key={slot}
            data-slot={slot % 8}
            points={line.points.map(({ at, value }) => `${x(at)},${y(value)}`).join(" ")}
          />
        ))}
      </svg>
      {lines.flatMap(({ slot, line }) =>
        // Every point where there is room. One alone has no line.
        times.length <= 40 || line.points.length === 1
          ? line.points.map(({ at, value }) => (
              <span
                key={`${slot} ${at}`}
                className="st-time-series__point"
                data-slot={slot % 8}
                style={place(x(at), y(value))}
              />
            ))
          : [],
      )}
    </>
  );
  const axes = {
    values: (
      <div className="st-time-series__values" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} style={place(0, y(tick))}>
            {format(tick)}
          </span>
        ))}
      </div>
    ),
    times: (
      <div className="st-time-series__times" aria-hidden="true">
        {timeTicks(from, to, precision).map((tick) => (
          <span key={tick.at} style={place(x(tick.at))}>
            {formatTime(tick.at, tick.precision, language, true)}
          </span>
        ))}
      </div>
    ),
  };
  // The same for who can't see it. In a box: a table itself does not get smaller than its rows.
  const table = (
    <div className="st-visually-hidden">
      <table>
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
              {lines.map(({ slot }, index) => {
                const value = byTime[index]!.get(time);
                return <td key={slot}>{value !== undefined && format(value)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return { times, x, y, valuesAt, format, plot, axes, table };
}
