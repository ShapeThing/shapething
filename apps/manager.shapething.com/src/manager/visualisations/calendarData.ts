import type { Term } from "@rdfjs/types";
import { localName, rdf, sh, shui, xsd } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { factory } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import type { QueryResult } from "./runQuery.ts";
import { checkedColumns, isProblem, type Columns, type Problem } from "./series.ts";
import { isDate } from "./values.ts";

export const calendar = st("Calendar");

export type CalendarColumns = {
  titleColumn: string;
  startColumn: string;
  endColumn?: string;
  thingColumn?: string;
};

// A calendar has days: not only a month or a year.
const isDay = (term: Term | undefined): boolean =>
  isDate(term) && /^\d{4}-\d{2}-\d{2}/.test(term!.value);

// The columns of the result a calendar draws, or what is wrong with them.
export function calendarColumns(result: QueryResult, columns: Columns): CalendarColumns | Problem {
  const checked = checkedColumns(result, columns, ["titleColumn", "startColumn"]);
  if (isProblem(checked)) return checked;
  if (!result.rows.some((row) => isDay(row[checked.startColumn]))) {
    return { problem: "calendar-no-dates" };
  }
  return checked;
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
  const whole = term.termType === "Literal" && term.datatype.equals(xsd("date"));
  return factory.literal(term.value, xsd(whole ? "date" : "dateTime"));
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
    const start = row[columns.startColumn];
    if (!start || !isDay(start)) return;
    const event = node(`event-${index}`);
    const name = row[columns.titleColumn];
    // A title that is a thing itself links to that.
    const thing = columns.thingColumn ? row[columns.thingColumn] : name;
    const end = columns.endColumn ? row[columns.endColumn] : undefined;
    const text =
      name?.termType === "NamedNode" ? (localName(name) ?? name.value) : (name?.value ?? "–");
    events.addQuad(factory.quad(event, rdf("type"), Event));
    events.addQuad(factory.quad(event, label, factory.literal(text)));
    events.addQuad(factory.quad(event, starts, dateOf(start)));
    if (end && isDay(end)) events.addQuad(factory.quad(event, ends, dateOf(end)));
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
