import type { Literal, NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { bestByLanguage } from "@/helpers/bestByLanguage.ts";
import { localName } from "@/helpers/localName.ts";
import { queryPrefixes, sh, shui, st, xsd } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import type { BCP47, LanguageRange } from "@/types/BCP47.ts";
import type { FacetPatterns } from "@/facets/facetQueries.ts";
import {
  asIconIri,
  effectiveLabelPredicates,
  resourceColor,
  termLabel,
} from "@/resolution/label.ts";
import {
  isUnsetPathNode,
  parsePathNode,
  parsePropertyPath,
  type PropertyPath,
} from "@/structure/paths/parsePropertyPath.ts";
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

export type CalendarRoles = {
  starts: StartRole[];
  ends: PropertyPath[];
  labels: PropertyPath[];
  // shui:IconRole paths, and the sh:defaultValue icons of those property shapes - an icon is
  // usually one for the whole class (see resolution/label.ts's valueNodeIcon).
  icons: PropertyPath[];
  defaultIcons: Term[];
  depictions: PropertyPath[];
  classifications: PropertyPath[];
  // st:href on a label property shape: where the event links to instead of its resource - the
  // event shows the label, so it links the way the label would (see structure/href.ts).
  hrefs: PropertyPath[];
};

export type EventClassification = { term: Term; label: string; color?: string };

export type CalendarEvent = {
  // Unique per occurrence: a yearly resource has one event per year shown.
  id: string;
  resource: Term;
  title: string;
  // YYYY-MM-DD for a whole day, or the xsd:dateTime value as is.
  start: string;
  // Exclusive, like FullCalendar's: the day after an inclusive end date.
  end?: string;
  allDay: boolean;
  // Birthday mode: how many years the occurrence is after the date, when that has a year.
  age?: number;
  // The resource's shui:IconRole icon, shui:DepictionRole image and shui:ClassificationRole
  // values - shown the way the viewers show them. The first classification with an st:ColorRole
  // color colors the event.
  icon?: string;
  depiction?: string;
  classifications: EventClassification[];
  // From st:href; without it the event links to its resource.
  href?: string;
};

function propertyShapesWithRole(
  nodeShapes: Term[],
  shapesGraph: RdfStore,
  role: NamedNode,
): Quad_Subject[] {
  return nodeShapes
    .flatMap((nodeShape) => shapesGraph.getQuads(nodeShape, sh("property")))
    .map((quad) => quad.object as Quad_Subject)
    .filter((property) => shapesGraph.getQuads(property, shui("propertyRole"), role).length > 0);
}

/**
 * The roles of `nodeShapes`' property shapes: the date roles that place a resource in the calendar,
 * and the label, icon, depiction and classification roles that show it there.
 */
export function calendarRoles(nodeShapes: Term[], shapesGraph: RdfStore): CalendarRoles {
  const paths = (properties: Quad_Subject[]) =>
    properties.flatMap((property) => {
      const path = parsePropertyPath(property, shapesGraph);
      return path ? [{ property, path }] : [];
    });
  const withRole = (role: NamedNode) =>
    paths(propertyShapesWithRole(nodeShapes, shapesGraph, role));
  const labelProperties = withRole(shui("LabelRole"));
  const labels = labelProperties.map(({ path }) => path);
  const icons = withRole(shui("IconRole"));
  return {
    starts: paths(propertyShapesWithRole(nodeShapes, shapesGraph, st("StartDateRole"))).map(
      ({ property, path }) => ({
        path,
        yearly: shapesGraph.getQuads(property, st("recurrence"), st("Yearly")).length > 0,
      }),
    ),
    ends: paths(propertyShapesWithRole(nodeShapes, shapesGraph, st("EndDateRole"))).map(
      ({ path }) => path,
    ),
    labels: labels.length > 0 ? labels : effectiveLabelPredicates(shapesGraph, "term"),
    icons: icons.map(({ path }) => path),
    defaultIcons: icons.flatMap(({ property }) =>
      shapesGraph.getQuads(property, sh("defaultValue")).map((quad) => quad.object),
    ),
    depictions: withRole(shui("DepictionRole")).map(({ path }) => path),
    classifications: withRole(shui("ClassificationRole")).map(({ path }) => path),
    hrefs: labelProperties.flatMap(({ property }) =>
      shapesGraph
        .getQuads(property, st("href"))
        .map((quad) => quad.object)
        .filter((node) => node.termType !== "Literal" && !isUnsetPathNode(node, shapesGraph))
        .map((node) => parsePathNode(node, shapesGraph)),
    ),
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

function resourceTitle(
  resource: Term,
  labels: PropertyPath[],
  dataGraph: RdfStore,
  languages: string[],
): string {
  const values = labels.flatMap((path) => walkPropertyPath(path, resource, dataGraph));
  const literals = values.filter((value): value is Literal => value.termType === "Literal");
  return (
    bestByLanguage(literals, languages as LanguageRange[])?.value ??
    literals[0]?.value ??
    localName(resource) ??
    resource.value
  );
}

type ResourceDescription = Pick<
  CalendarEvent,
  "title" | "icon" | "depiction" | "classifications" | "href"
>;

/** How a resource shows in the calendar, by `roles` - the same roles the viewers show it by. */
function describeResource(
  resource: Term,
  roles: CalendarRoles,
  dataGraph: RdfStore,
  shapesGraph: RdfStore,
  languages: string[],
): ResourceDescription {
  const walk = (paths: PropertyPath[]) =>
    paths.flatMap((path) => walkPropertyPath(path, resource, dataGraph));

  const icon = [...walk(roles.icons), ...roles.defaultIcons]
    .map(asIconIri)
    .find((iri) => iri !== undefined)?.value;
  const depiction = walk(roles.depictions).find((value) => value.termType === "NamedNode")?.value;

  // Literal classifications are translations of one another (one chip, in the best language);
  // every resource is a chip of its own, labelled and colored by its own shapes.
  const values = walk(roles.classifications);
  const literals = values.filter((value): value is Literal => value.termType === "Literal");
  const bestLiteral = bestByLanguage(literals, languages as LanguageRange[]);
  const resources = values.filter(
    (value, index) =>
      value.termType !== "Literal" && values.findIndex((other) => other.equals(value)) === index,
  );
  const classifications: EventClassification[] = [
    ...(bestLiteral ? [{ term: bestLiteral, label: bestLiteral.value }] : []),
    ...resources.map((term) => ({
      term,
      label:
        termLabel({ term, shapesGraph, dataGraph, languages: languages as BCP47[] }) ??
        localName(term) ??
        term.value,
      color: resourceColor(term, dataGraph, shapesGraph),
    })),
  ];

  const href = walk(roles.hrefs).find((value) => value.termType !== "BlankNode")?.value;

  return {
    title: resourceTitle(resource, roles.labels, dataGraph, languages),
    icon,
    depiction,
    classifications,
    href,
  };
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
