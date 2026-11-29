import { useMemo, useState } from "react";
import { calendarEvents, calendarRoles, type DateWindow } from "@/calendar/events.ts";
import ResourceCalendar from "@/outputs/render/components/ResourceCalendar/index.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useDataGraphObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { valueNodeShapes } from "@/resolution/label.ts";
import type { WidgetProps } from "@/widgets/types.ts";

/**
 * A property-wide viewer (see meta.ts's singleUnifiedWidget) showing every value of the property
 * as events in one calendar - the property-level counterpart of calendar mode, on the same
 * ResourceCalendar. The values are resources; when they take place comes from the
 * st:StartDateRole/st:EndDateRole properties of their node shapes (sh:node, or the shapes of their
 * sh:class), every year again with st:recurrence st:Yearly. E.g. a person's appointments, or a
 * family's birthdays.
 */
export default function CalendarViewer({ shape }: WidgetProps) {
  const { calendarView, calendarDate } = useEnvironment();
  const { activeLanguage } = useContentLanguage();
  const [window, setWindow] = useState<DateWindow>();
  const resources = useDataGraphObjects(shape);
  const roles = useMemo(() => calendarRoles(valueNodeShapes(shape), shape.shapesGraph), [shape]);
  const events = useMemo(
    () =>
      window
        ? calendarEvents({
            resources,
            roles,
            dataGraph: shape.dataGraph,
            shapesGraph: shape.shapesGraph,
            window,
            languages: [activeLanguage],
          })
        : [],
    [window, resources, roles, shape, activeLanguage],
  );

  return (
    <ResourceCalendar
      className="st-calendar-viewer"
      events={events}
      onWindowChange={setWindow}
      view={calendarView}
      initialDate={calendarDate}
    />
  );
}
