import type { Term } from "@rdfjs/types";
import { localName, rdf, sh, shui, xsd } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { factory, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { columnNamed, labelOf, type Problem } from "./columns.ts";
import type { QueryResult } from "./runQuery.ts";

export const calendar = st("Calendar");

type Settings = { event?: string; start?: string; end?: string };
type CalendarColumns = { event: string; start: string; end?: string };

// A calendar's saved query, absent when it was deleted, and the columns of its result it names.
export const calendarOf = (store: RdfStore, term: Resource): Settings & { query?: Resource } => ({
  query: store.getQuads(term, st("query"))[0]?.object as Resource | undefined,
  event: columnNamed(store, term, "eventColumn"),
  start: columnNamed(store, term, "startColumn"),
  end: columnNamed(store, term, "endColumn"),
});

const dateTypes = ["date", "dateTime", "dateTimeStamp"].map((name) => xsd(name).value);
const isDate = (term: Term | undefined): boolean =>
  term?.termType === "Literal" &&
  dateTypes.includes(term.datatype.value) &&
  /^\d{4}-\d{2}-\d{2}/.test(term.value);

// The result's columns a calendar draws: those it names, or else the first two with dates, and the first
// of the rest that isn't the labels of another. Or what is wrong.
export function calendarColumnsOf(
  { variables, rows }: QueryResult,
  settings: Settings,
): CalendarColumns | Problem {
  const named = [settings.event, settings.start, settings.end];
  for (const column of named) {
    if (column && !variables.includes(column)) {
      return { problem: "chart-no-column", vars: { column } };
    }
  }
  const hasDates = (variable: string) => rows.some((row) => isDate(row[variable]));
  const dates = variables.filter((variable) => !named.includes(variable) && hasDates(variable));
  const start = settings.start ?? dates.shift();
  if (!start || !hasDates(start)) return { problem: "calendar-no-dates" };
  const end = settings.end ?? dates.shift();
  const labels = new Set(variables.map(labelOf));
  const event =
    settings.event ??
    variables.find(
      (variable) => !named.includes(variable) && !labels.has(variable) && !hasDates(variable),
    );
  if (!event) return { problem: "calendar-no-event" };
  return { event, start, end };
}

const node = (name: string) => factory.namedNode(`urn:manager:calendar:${name}`);
const Event = node("Event");
const [label, starts, ends, about] = ["label", "start", "end", "about"].map(node) as [
  ReturnType<typeof node>,
  ReturnType<typeof node>,
  ReturnType<typeof node>,
  ReturnType<typeof node>,
];

// The shape the renderer's calendar draws the events by, each linking to the thing it is of.
export const eventShape = node("shape");
export const eventShapes = RdfStore.createDefault();
eventShapes.addQuad(factory.quad(eventShape, rdf("type"), sh("NodeShape")));
eventShapes.addQuad(factory.quad(eventShape, sh("targetClass"), Event));
for (const [path, role] of [
  [label, shui("LabelRole")],
  [starts, st("StartDateRole")],
  [ends, st("EndDateRole")],
] as const) {
  const property = factory.namedNode(`${path.value}-property`);
  eventShapes.addQuad(factory.quad(eventShape, sh("property"), property));
  eventShapes.addQuad(factory.quad(property, sh("path"), path));
  eventShapes.addQuad(factory.quad(property, shui("propertyRole"), role));
  if (path === label) eventShapes.addQuad(factory.quad(property, st("href"), about));
}

export type CalendarData = {
  events: RdfStore;
  // The day to open at, YYYY-MM-DD.
  date: string;
  things: Term[];
};

// A date for the calendar, which shows an xsd:dateTime at its time and any other on its whole day.
const dateOf = (term: Term) => {
  const isDay = term.termType === "Literal" && term.datatype.equals(xsd("date"));
  return factory.literal(term.value, xsd(isDay ? "date" : "dateTime"));
};

// An event for each row with a start: a row of its own, as one thing can take place more than once.
export function calendarData(
  { rows }: QueryResult,
  columns: CalendarColumns,
  // YYYY-MM-DD.
  today: string,
): CalendarData {
  const events = RdfStore.createDefault();
  const days: string[] = [];
  const things: Term[] = [];
  rows.forEach((row, index) => {
    const start = row[columns.start];
    if (!start || !isDate(start)) return;
    const event = node(`event-${index}`);
    const thing = row[columns.event];
    const end = columns.end ? row[columns.end] : undefined;
    const name = row[labelOf(columns.event)] ?? thing;
    const text =
      name?.termType === "NamedNode" ? (localName(name) ?? name.value) : (name?.value ?? "–");
    events.addQuad(factory.quad(event, rdf("type"), Event));
    events.addQuad(factory.quad(event, label, factory.literal(text)));
    events.addQuad(factory.quad(event, starts, dateOf(start)));
    if (end && isDate(end)) events.addQuad(factory.quad(event, ends, dateOf(end)));
    if (thing?.termType === "NamedNode") {
      events.addQuad(factory.quad(event, about, thing));
      things.push(thing);
    }
    days.push(start.value.slice(0, 10));
  });
  return { events, date: openingDay(days, today), things };
}

// Today when something starts this month, else the next day something does, else the last one: a calendar
// that opens on an empty month looks like one without events.
export function openingDay(days: string[], today: string): string {
  if (days.some((day) => day.slice(0, 7) === today.slice(0, 7))) return today;
  const sorted = [...days].sort();
  return sorted.find((day) => day > today) ?? sorted.at(-1) ?? today;
}
