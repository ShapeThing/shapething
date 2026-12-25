import { ShaclRenderer } from "@shapething/shacl-renderer";
import { useMemo } from "react";
import type { Resource } from "../data-model/rdf.ts";
import { useRendererSettings } from "../app/rendererProps.ts";
import {
  calendarColumns,
  calendarData,
  eventShape,
  eventShapes,
  type CalendarColumns,
  type CalendarData,
} from "./calendarData.ts";
import { ChartFrame } from "./ChartFrame.tsx";
import { useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import { useSeries } from "./useSeries.tsx";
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
  const { enabled, running, again, drawn, problems, textOf } = useSeries(term, calendarColumns);
  const [found] = drawn;
  const result = found?.result;
  const key = JSON.stringify(found?.data);
  // The same graph for the same result: the renderer starts over for another one.
  const data = useMemo(
    () => result && calendarData(result, JSON.parse(key) as CalendarColumns, today(), textOf),
    [result, key, textOf],
  );
  if (!enabled) return null;
  return (
    <ChartFrame running={running} again={again} problems={problems}>
      {data && <Events data={data} describe={result!.describe} />}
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
