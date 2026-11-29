import type { Quad_Subject } from "@rdfjs/types";
import { clsx } from "clsx";
import { useMemo, useState } from "react";
import {
  calendarEvents,
  calendarRoles,
  calendarWindowQuery,
  type DateWindow,
} from "@/calendar/events.ts";
import ContentLanguageSwitcher from "@/outputs/render/components/ContentLanguageSwitcher/index.tsx";
import InterfaceLanguageSwitcher from "@/outputs/render/components/InterfaceLanguageSwitcher/index.tsx";
import ResourceCalendar from "@/outputs/render/components/ResourceCalendar/index.tsx";
import {
  useCollectionSource,
  useResourcesWithData,
} from "@/outputs/render/hooks/useCollection.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import type { ModeProps } from "@/outputs/render/render.tsx";
import "./style.css";

/**
 * Calendar mode: every target of nodeShapes - narrowed by Environment.filterShape - as events, by
 * the st:StartDateRole/st:EndDateRole properties of those shapes, every year again for one with
 * st:recurrence st:Yearly (birthday mode). Only the resources with an event in the days shown are
 * queried, from the dataGraph or Environment.facetsEndpoint - see calendar/events.ts.
 */
export default function CalendarModeWrapper({ className }: ModeProps) {
  const { nodeShapes, shapesGraph, calendarView, calendarDate } = useEnvironment();
  const { activeLanguage } = useContentLanguage();
  const [window, setWindow] = useState<DateWindow>();

  const rootShapes = nodeShapes as Quad_Subject[];
  const roles = useMemo(() => calendarRoles(rootShapes, shapesGraph), [rootShapes, shapesGraph]);
  const collectionSource = useCollectionSource(rootShapes);
  const query = window ? calendarWindowQuery(collectionSource.patterns, roles, window) : undefined;
  const { rows, dataGraph } = useResourcesWithData(collectionSource, query);

  const events = useMemo(
    () =>
      window
        ? calendarEvents({
            resources: rows,
            roles,
            dataGraph,
            shapesGraph,
            window,
            languages: [activeLanguage],
          })
        : [],
    [window, rows, roles, dataGraph, shapesGraph, activeLanguage],
  );

  return (
    <div className={clsx("st-calendar-mode", className)}>
      <header className="st-header">
        <InterfaceLanguageSwitcher />
        <ContentLanguageSwitcher />
      </header>
      <ResourceCalendar
        // The view and date a calendar opens with: a new one opens it anew.
        key={`${calendarView}|${calendarDate}`}
        events={events}
        onWindowChange={setWindow}
        view={calendarView}
        initialDate={calendarDate}
      />
    </div>
  );
}
