import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { queryPrefixes, st, xsd } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import type { FacetPatterns } from "@/facets/facetQueries.ts";
import {
  describeResource,
  resourceRoles,
  rolePaths,
  type ResourceClassification,
  type ResourceDescription,
  type ResourceRoles,
} from "@/collection/resourceDescription.ts";
import type { PropertyPath } from "@/structure/paths/parsePropertyPath.ts";
import { toSparql } from "@/structure/paths/toSparql.ts";
import { walkPropertyPath } from "@/structure/paths/walkPropertyPath.ts";

/**
 * The calendar side of the collection outputs (calendar mode and st:CalendarViewer): which
 * properties of a resource say when it takes place (st:StartDateRole, st:EndDateRole), whether that
 * repeats (st:recurrence st:Yearly - e.g. a birthday), and the events that gives for a window of
 * days. Pure: no React, no FullCalendar - the components only show what this returns.
 *
 * Dates are compared as text on their first ten characters (YYYY-MM-DD), the same in SPARQL and
 * here, so an xsd:date and an xsd:dateTime compare the way their calendar days do.
 */

export type DateWindow = {
  // The first day shown, YYYY-MM-DD.
  start: string;
  // The day after the last day shown, YYYY-MM-DD - exclusive, like FullCalendar's own ranges.
  end: string;
};

export type StartRole = { path: PropertyPath; yearly: boolean };

export type CalendarRoles = ResourceRoles & {
  starts: StartRole[];
  ends: PropertyPath[];
};

export type EventClassification = ResourceClassification;

export type CalendarEvent = ResourceDescription & {
  // Unique per occurrence: a yearly resource has one event per year shown.
  id: string;
  resource: Term;
  // YYYY-MM-DD for a whole day, or the xsd:dateTime value as is.
  start: string;
  // Exclusive, like FullCalendar's: the day after an inclusive end date.
  end?: string;
  allDay: boolean;
  // Birthday mode: how many years the occurrence is after the date, when that has a year.
  age?: number;
};

/**
 * The roles of `nodeShapes`' property shapes: the date roles that place a resource in the calendar,
 * and the label, icon, depiction and classification roles that show it there (see
 * collection/resourceDescription.ts).
 */
export function calendarRoles(nodeShapes: Term[], shapesGraph: RdfStore): CalendarRoles {
  return {
    ...resourceRoles(nodeShapes, shapesGraph),
    starts: rolePaths(nodeShapes, shapesGraph, st("StartDateRole")).map(({ property, path }) => ({
      path,
      yearly: shapesGraph.getQuads(property, st("recurrence"), st("Yearly")).length > 0,
    })),
    ends: rolePaths(nodeShapes, shapesGraph, st("EndDateRole")).map(({ path }) => path),
  };
}

// YYYY-MM-DD arithmetic in UTC, so no time zone or daylight saving shifts a day.
function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const dayOf = (value: string) => value.slice(0, 10);
const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

// The month and day of a date, from an xsd:date/xsd:dateTime ("1990-05-01", with an optional
// zone) or an xsd:gMonthDay ("--05-01"); the year when there is one.
function parseMonthDay(value: string): { year?: number; monthDay: string } | undefined {
  const match = /^(?:(-?\d{4,})|-)-(\d{2}-\d{2})/.exec(value);
  if (!match) return undefined;
  return { year: match[1] !== undefined ? Number(match[1]) : undefined, monthDay: match[2] };
}

/**
 * The SPARQL text (over ?d) for the "MM-DD" of a date, in the same shapes parseMonthDay reads -
 * birthday mode filters on it, since the year never matches the window.
 */
const monthDaySparql = (variable: string) =>
  `REPLACE(STR(${variable}), "^-*[0-9]*-?([0-9][0-9]-[0-9][0-9]).*$", "$1")`;

/**
 * The resources with an event in `window`: the collection's targets and filter, and a start (and
 * end) date overlapping the window - or, for a yearly start, a day and month inside it. Every
 * start role is its own branch, so a resource with a birthday and an anniversary is found by
 * either.
 */
export function calendarWindowQuery(
  { targets, filter }: FacetPatterns,
  roles: CalendarRoles,
  window: DateWindow,
  limit = 1000,
): string | undefined {
  if (roles.starts.length === 0) return undefined;
  const ends = roles.ends.map((path) => `(${toSparql(path)})`).join("|");
  const lastDay = addDays(window.end, -1);
  const spansYear = addDays(window.start, 365) <= window.end;
  const from = window.start.slice(5);
  const to = lastDay.slice(5);
  // 29 February shows on 28 February in a year without it, so a window with a 28 February finds it
  // too - calendarEvents then places it exactly.
  const range =
    from <= to ? `?md >= "${from}" && ?md <= "${to}"` : `?md >= "${from}" || ?md <= "${to}"`;
  const hasFebruary28 = [Number(window.start.slice(0, 4)), Number(lastDay.slice(0, 4))].some(
    (year) => {
      const day = `${String(year).padStart(4, "0")}-02-28`;
      return day >= window.start && day < window.end;
    },
  );
  const monthDayCondition = spansYear
    ? "true"
    : hasFebruary28
      ? `(${range}) || ?md = "02-29"`
      : range;

  const branches = roles.starts.map(({ path, yearly }) =>
    yearly
      ? `{ ?this ${toSparql(path)} ?start . BIND(${monthDaySparql("?start")} AS ?md) FILTER(${monthDayCondition}) }`
      : `{ ?this ${toSparql(path)} ?start . ${ends ? `OPTIONAL { ?this ${ends} ?end . }` : ""}
  FILTER(SUBSTR(STR(?start), 1, 10) < "${window.end}" && SUBSTR(STR(COALESCE(?end, ?start)), 1, 10) >= "${window.start}") }`,
  );

  return `${queryPrefixes}
SELECT DISTINCT ?this WHERE {
${targets}
${filter}
${branches.join("\nUNION\n")}
}
ORDER BY ?this
LIMIT ${limit}`;
}

/**
 * Every event `resources` have in `window`, by `roles`. A yearly start gives an event on its day
 * and month in each year of the window (29 February on 28 February when the year has none), from
 * the year of the date on when it has one; anything else gives one event when it overlaps the
 * window. An xsd:dateTime keeps its time, any other date is a whole day.
 */
export function calendarEvents({
  resources,
  roles,
  dataGraph,
  shapesGraph,
  window,
  languages,
}: {
  resources: Term[];
  roles: CalendarRoles;
  dataGraph: RdfStore;
  shapesGraph: RdfStore;
  window: DateWindow;
  languages: string[];
}): CalendarEvent[] {
  const firstYear = Number(window.start.slice(0, 4));
  const lastYear = Number(addDays(window.end, -1).slice(0, 4));

  return resources.flatMap((resource) => {
    const description = describeResource(resource, roles, dataGraph, shapesGraph, languages);
    const ends = roles.ends.flatMap((path) => walkPropertyPath(path, resource, dataGraph));

    return roles.starts.flatMap(({ path, yearly }, roleIndex) =>
      walkPropertyPath(path, resource, dataGraph).flatMap((startTerm): CalendarEvent[] => {
        if (startTerm.termType !== "Literal") return [];
        const id = `${termKey(resource)}|${roleIndex}|${startTerm.value}`;

        if (yearly) {
          const parsed = parseMonthDay(startTerm.value);
          if (!parsed) return [];
          const events: CalendarEvent[] = [];
          for (let year = firstYear; year <= lastYear; year++) {
            if (parsed.year !== undefined && year < parsed.year) continue;
            const monthDay =
              parsed.monthDay === "02-29" && !isLeapYear(year) ? "02-28" : parsed.monthDay;
            const day = `${String(year).padStart(4, "0")}-${monthDay}`;
            if (day < window.start || day >= window.end) continue;
            events.push({
              ...description,
              id: `${id}|${year}`,
              resource,
              start: day,
              allDay: true,
              age: parsed.year !== undefined ? year - parsed.year : undefined,
            });
          }
          return events;
        }

        const allDay = !startTerm.datatype.equals(xsd("dateTime"));
        const start = allDay ? dayOf(startTerm.value) : startTerm.value;
        const endTerm = ends.find((term) => term.termType === "Literal");
        // An end date is the last day of the event; FullCalendar's end is the day after it.
        const end = endTerm
          ? allDay
            ? addDays(dayOf(endTerm.value), 1)
            : endTerm.value
          : undefined;
        const lastDay = end ? (allDay ? addDays(end, -1) : dayOf(end)) : dayOf(start);
        if (dayOf(start) >= window.end || lastDay < window.start) return [];
        return [{ ...description, id, resource, start, end, allDay }];
      }),
    );
  });
}
