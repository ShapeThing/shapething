import FullCalendar, { type CalendarRef, type DatesSetInfo } from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import listPlugin from "@fullcalendar/react/list";
import allLocales from "@fullcalendar/react/locales-all";
import classicThemePlugin from "@fullcalendar/react/themes/classic";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import { Localized } from "@fluent/react";
import { clsx } from "clsx";
import { useMemo, useRef, useState } from "react";
import type { CalendarEvent, DateWindow } from "@/calendar/events.ts";
import { primarySubtag } from "@/helpers/bestByLanguage.ts";
import { ClassificationChips } from "@/outputs/render/components/ClassificationChip/index.tsx";
import Link from "@/outputs/render/components/Link/index.tsx";
import Tooltip from "@/outputs/render/components/Tooltip/index.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { useResizedImage } from "@/outputs/render/hooks/useResizedImage.ts";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "./style.css";

export type CalendarView = "month" | "week" | "day" | "agenda";

const VIEWS: Record<CalendarView, string> = {
  month: "dayGridMonth",
  week: "timeGridWeek",
  day: "timeGridDay",
  agenda: "listMonth",
};

// The views the toolbar switches between when Environment.calendarViews doesn't say.
const DEFAULT_VIEWS: CalendarView[] = ["month", "week", "agenda"];

// FullCalendar's locale for an interface language: the exact one (en-GB -> en-gb), else the one
// for its primary subtag (nl-NL -> nl), else FullCalendar's own default.
function calendarLocale(language: string): string | undefined {
  const codes = new Set(allLocales.map((locale) => locale.code));
  const exact = language.toLowerCase();
  if (codes.has(exact)) return exact;
  const primary = primarySubtag(language);
  return codes.has(primary) ? primary : undefined;
}

type EventProps = Omit<CalendarEvent, "id" | "title" | "start" | "end" | "allDay">;

/**
 * Resources as events in a calendar (FullCalendar), shared by calendar mode and st:CalendarViewer.
 * Only shows what it is given: `onWindowChange` reports which days are shown, so the caller
 * computes the events for those (see calendar/events.ts). The toolbar is the renderer's own, with
 * its own buttons and interface strings; Environment.calendarOptions passes anything else on to
 * FullCalendar.
 */
export default function ResourceCalendar({
  events,
  onWindowChange,
  view,
  initialDate,
  className,
}: {
  events: CalendarEvent[];
  onWindowChange: (window: DateWindow) => void;
  view?: CalendarView;
  initialDate?: string;
  className?: string;
}) {
  const { calendarOptions, calendarViews = DEFAULT_VIEWS } = useEnvironment();
  const initialView = view ?? calendarViews[0] ?? "month";
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const calendarRef = useRef<CalendarRef>(null);
  const [shown, setShown] = useState<{ title: string; viewType: string }>();

  const eventInputs = useMemo(
    () =>
      events.map(({ id, title, start, end, allDay, ...props }) => {
        // The first classification with an st:ColorRole color colors the event. Without one the
        // key is left out altogether: FullCalendar takes `color: undefined` as no color at all, a
        // transparent event with white text, rather than falling back to the theme's.
        const color = props.classifications.find((classification) => classification.color)?.color;
        return {
          id,
          title,
          start,
          end,
          allDay,
          ...(color ? { color } : {}),
          extendedProps: props satisfies EventProps,
        };
      }),
    [events],
  );

  const api = () => calendarRef.current?.getApi();
  const handleDatesSet = (info: DatesSetInfo) => {
    setShown({ title: info.view.title, viewType: info.view.type });
    onWindowChange({ start: info.startStr.slice(0, 10), end: info.endStr.slice(0, 10) });
  };

  return (
    <div className={clsx("st-calendar", className)}>
      <div className="st-calendar__toolbar">
        <div className="st-calendar__navigation">
          <Localized id="calendar-previous" attrs={{ "aria-label": true }}>
            <button
              type="button"
              className="st-button"
              aria-label="Previous"
              onClick={() => api()?.prev()}
            >
              <span className="st-calendar__chevron st-calendar__chevron--previous" />
            </button>
          </Localized>
          <Localized id="calendar-next" attrs={{ "aria-label": true }}>
            <button
              type="button"
              className="st-button"
              aria-label="Next"
              onClick={() => api()?.next()}
            >
              <span className="st-calendar__chevron st-calendar__chevron--next" />
            </button>
          </Localized>
          <Localized id="calendar-today">
            <button type="button" className="st-button" onClick={() => api()?.today()}>
              Today
            </button>
          </Localized>
        </div>
        <h2 className="st-calendar__title">{shown?.title}</h2>
        {calendarViews.length > 1 && (
          <div className="st-calendar__views">
            {calendarViews.map((toolbarView) => {
              const pressed = shown?.viewType === VIEWS[toolbarView];
              return (
                <Localized key={toolbarView} id={`calendar-view-${toolbarView}`}>
                  <button
                    type="button"
                    className={clsx("st-button", pressed && "st-button--primary")}
                    aria-pressed={pressed}
                    onClick={() => api()?.changeView(VIEWS[toolbarView])}
                  >
                    {toolbarView}
                  </button>
                </Localized>
              );
            })}
          </div>
        )}
      </div>
      <FullCalendar
        locales={allLocales}
        locale={calendarLocale(activeInterfaceLanguage)}
        height="auto"
        dayMaxEvents
        {...calendarOptions}
        ref={calendarRef}
        plugins={[
          dayGridPlugin,
          timeGridPlugin,
          listPlugin,
          classicThemePlugin,
          ...(calendarOptions?.plugins ?? []),
        ]}
        initialView={VIEWS[initialView]}
        initialDate={initialDate}
        headerToolbar={false}
        events={eventInputs}
        datesSet={handleDatesSet}
        // Events in a day cell (the month view, the all-day row) get a bit more room than the
        // classic theme gives them - see .st-calendar__day-event. The agenda's rows are its own.
        rowEventClass="st-calendar__day-event"
        listItemEventClass={(info) =>
          !info.view.type.startsWith("list") && "st-calendar__day-event"
        }
        eventContent={(info) => (
          <EventContent
            title={info.event.title}
            props={info.event.extendedProps as EventProps}
            // Only the agenda view has room for classifications next to the title; in the month and
            // week views an event can be as narrow as a day column, so they are in its tooltip.
            roomy={info.view.type.startsWith("list")}
            // In a grid an event is cut off at its cell; hovering shows it whole. The agenda view
            // already shows everything.
            withTooltip={!info.view.type.startsWith("list")}
          />
        )}
      />
    </div>
  );
}

/**
 * One event: its resource's depiction or icon, its title linking to its st:href or else to the
 * resource itself (the way the viewers link a value, so ShaclRenderer's resolveLink applies), the
 * age in birthday mode and - in the agenda view, which has room for them (`roomy`) - its
 * classifications.
 * With `withTooltip`, hovering or focusing it shows all of that uncut.
 */
function EventContent({
  title,
  props,
  roomy,
  withTooltip,
}: {
  title: string;
  props: EventProps;
  roomy: boolean;
  withTooltip: boolean;
}) {
  const { resource, href, classifications } = props;
  const link = href ?? (resource.termType === "NamedNode" ? resource.value : undefined);
  const summary = <EventSummary title={title} props={props} imageSize={64} />;

  const event = (
    <span className="st-calendar__event">
      {link ? (
        <Link href={link} className="st-calendar__event-link">
          {summary}
        </Link>
      ) : (
        <span className="st-calendar__event-link">{summary}</span>
      )}
      {/* Next to the event's link, not in it: a chip links to its classification itself. */}
      {roomy && classifications.length > 0 && (
        <span className="st-calendar__event-classifications">
          <ClassificationChips classifications={classifications} />
        </span>
      )}
    </span>
  );

  return withTooltip ? (
    <Tooltip
      bare
      placement="top"
      className="st-calendar__event-tooltip"
      tip={
        <span className="st-calendar__event-tip">
          <EventSummary title={title} props={props} imageSize={64} />
          {classifications.length > 0 && <ClassificationChips classifications={classifications} />}
        </span>
      }
      enabled
    >
      {event}
    </Tooltip>
  ) : (
    event
  );
}

/** An event's image, title and age - in the event itself and, uncut, in its tooltip. */
function EventSummary({
  title,
  props: { age, icon, depiction },
  imageSize,
}: {
  title: string;
  props: EventProps;
  imageSize: number;
}) {
  const depictionSource = useResizedImage(depiction, {
    width: imageSize,
    height: imageSize,
    fit: "cover",
  });
  const iconSource = useResizedImage(depictionSource ? undefined : icon, {
    width: imageSize / 2,
    height: imageSize / 2,
    fit: "contain",
  });
  const image = depictionSource ?? iconSource;

  return (
    <>
      {image && (
        <img
          className={clsx(
            "st-calendar__event-image",
            depictionSource && "st-calendar__event-image--depiction",
          )}
          src={image.src}
          onError={image.onError}
          loading="lazy"
          alt=""
        />
      )}
      <span className="st-calendar__event-title">{title}</span>
      {age !== undefined && (
        <Localized id="calendar-age" vars={{ age }} attrs={{ title: true }}>
          <span className="st-calendar__event-age">{String(age)}</span>
        </Localized>
      )}
    </>
  );
}
