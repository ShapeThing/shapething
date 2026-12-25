import { Localized } from "@fluent/react";
import { use, type ReactNode } from "react";
import type { Resource } from "../data-model/rdf.ts";
import { ResourceLabel } from "../hierarchy/resourceLabel.tsx";
import { PreviewContext } from "./preview.ts";
import "./chartFrame.css";

// Around every kind of chart: the button that runs its queries again, what is wrong with it, and what
// to say while there is nothing to draw (`children`).
export function ChartFrame({
  running,
  again,
  legend,
  problems,
  children,
}: {
  running: boolean;
  again: () => void;
  legend?: ReactNode;
  problems: ReactNode[];
  children?: ReactNode;
}) {
  const isPreview = use(PreviewContext) !== undefined;
  return (
    <section className="st-chart" aria-busy={running}>
      {(legend || !isPreview) && (
        <header>
          {legend}
          {!isPreview && (
            <button type="button" className="st-button st-button-small" onClick={again}>
              <Localized id="chart-refresh" />
            </button>
          )}
        </header>
      )}
      {problems}
      {/* Only to look at in a form: a link would leave it. */}
      {(children && isPreview ? <div inert>{children}</div> : children) ||
        (problems.length === 0 && (
          <p>
            <Localized id={running ? "query-running" : "chart-empty"} />
          </p>
        ))}
    </section>
  );
}

// The names of what is drawn, each with its colour.
export function Legend({ items }: { items: { slot: number; name: ReactNode }[] }) {
  return (
    <ul className="st-chart__legend">
      {items.map(({ slot, name }) => (
        <li key={slot} data-slot={slot % 8}>
          {name}
        </li>
      ))}
    </ul>
  );
}

// `id`: a message id. `query`: the one it is about, where a chart has several.
export function ChartProblem({
  id,
  vars,
  query,
  isNote,
}: {
  id: string;
  vars?: Record<string, string | number>;
  query?: Resource;
  // Good to know, but nothing is wrong.
  isNote?: boolean;
}) {
  return (
    <p role={isNote ? "status" : "alert"} className={isNote ? "st-chart__note" : "st-chart__error"}>
      {query && (
        <>
          <QueryName query={query} />:{" "}
        </>
      )}
      <Localized id={id} vars={vars} />
    </p>
  );
}

// What a series is called: its query, with the column its numbers are in where that query has more.
export function SeriesName({ query, column }: { query: Resource; column: string | undefined }) {
  return (
    <>
      <QueryName query={query} />
      {column && `: ${column}`}
    </>
  );
}

export function QueryName({ query }: { query: Resource }) {
  return <ResourceLabel term={query}>{(label) => label ?? query.value}</ResourceLabel>;
}
