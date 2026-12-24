import { ShaclRenderer } from "@shapething/shacl-renderer";
import { useMemo } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import { useRendererSettings } from "../app/rendererProps.ts";
import {
  calendarColumnsOf,
  calendarData,
  calendarOf,
  eventShape,
  eventShapes,
  type CalendarData,
} from "./calendarData.ts";
import { ChartFrame, ChartProblem } from "./ChartFrame.tsx";
import { useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import { useChartQuery } from "./useChartQuery.ts";
import "./calendar.css";

const nodeShapes = [eventShape];
// As high as its box (calendar.css): by itself a month grows with the width of the page.
const calendarOptions = { height: "100%" };

// YYYY-MM-DD, here and now.
const today = () => {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

// A calendar on its page: an event for each row its query finds.
export function Calendar({ term }: { term: Resource }) {
  const { store } = useDataModel();
  const { query, event, start, end } = calendarOf(store, term);
  const { enabled, running, again, result, problem } = useChartQuery(query);
  // The same graph for the same result: the renderer starts over for another one.
  const data = useMemo(() => {
    if (!result) return undefined;
    const columns = calendarColumnsOf(result, { event, start, end });
    return "problem" in columns ? columns : calendarData(result, columns, today());
  }, [result, event, start, end]);
  if (!enabled) return null;

  const wrong = problem ?? (data && "problem" in data ? data : undefined);
  return (
    <ChartFrame
      running={running}
      again={again}
      problems={wrong ? [<ChartProblem key="problem" id={wrong.problem} vars={wrong.vars} />] : []}
    >
      {data && "events" in data && <Events data={data} describe={result!.describe} />}
    </ChartFrame>
  );
}

// The renderer's own calendar, with its months, weeks and agenda.
function Events({
  data: { events, date, things },
  describe,
}: {
  data: CalendarData;
  describe: QueryResult["describe"];
}) {
  const settings = useRendererSettings();
  const resolveLink = useTermLinks(things, describe);
  return (
    <div className="st-chart__calendar">
      <ShaclRenderer
        {...settings}
        mode="calendar"
        shapesGraph={eventShapes}
        nodeShapes={nodeShapes}
        dataGraph={events}
        calendarDate={date}
        calendarOptions={calendarOptions}
        resolveLink={resolveLink}
      />
    </div>
  );
}
