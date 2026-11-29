import { describe, expect, test } from "vite-plus/test";
import type { Quad_Subject } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { ex, queryPrefixes } from "@/helpers/namespaces.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import type { QuerySource } from "@/helpers/queryEngine.ts";
import { facetQueryRunner, parseInstances } from "@/facets/facetQueries.ts";
import { sparqlEndpointFetch } from "@/facets/testing/sparqlEndpointShim.ts";
import { collectionPatterns } from "@/collection/collectionQuery.ts";
import {
  calendarEvents,
  calendarRoles,
  calendarWindowQuery,
  type DateWindow,
} from "@/calendar/events.ts";

// Made-up people and events.
const SHAPES = `${queryPrefixes}
ex:PersonShape a sh:NodeShape ; sh:targetClass ex:Person ;
  sh:property [ sh:path ex:name ; shui:propertyRole shui:LabelRole ] ,
    [ sh:path ex:birthDate ; shui:propertyRole st:StartDateRole ; st:recurrence st:Yearly ] .
ex:EventShape a sh:NodeShape ; sh:targetClass ex:Event ;
  sh:property [ sh:path ex:name ; shui:propertyRole shui:LabelRole ] ,
    [ sh:path ex:startDate ; shui:propertyRole st:StartDateRole ] ,
    [ sh:path ex:endDate ; shui:propertyRole st:EndDateRole ] .
`;

const DATA = `${queryPrefixes}
ex:clara a ex:Person ; ex:name "Clara de Vries" ; ex:birthDate "1990-05-01"^^xsd:date .
ex:leap a ex:Person ; ex:name "Lotte Leap" ; ex:birthDate "2000-02-29"^^xsd:date .
ex:noyear a ex:Person ; ex:name "Mila Zonderjaar" ; ex:birthDate "--05-03"^^xsd:gMonthDay .
ex:newyear a ex:Person ; ex:name "Nina Nieuwjaar" ; ex:birthDate "1985-01-02"^^xsd:date .
ex:future a ex:Person ; ex:name "Fenna Toekomst" ; ex:birthDate "2030-05-01"^^xsd:date .
ex:fair a ex:Event ; ex:name "Cheese fair" ; ex:startDate "2026-04-29"^^xsd:date ; ex:endDate "2026-05-02"^^xsd:date .
ex:meeting a ex:Event ; ex:name "Planning" ; ex:startDate "2026-05-04T10:00:00"^^xsd:dateTime .
ex:old a ex:Event ; ex:name "Last year" ; ex:startDate "2025-05-04"^^xsd:date .
`;

const MAY_2026: DateWindow = { start: "2026-05-01", end: "2026-06-01" };

async function fixture(rootShape: string) {
  const shapesGraph = await parseRdf(SHAPES, "text/turtle");
  const dataGraph = await parseRdf(DATA, "text/turtle");
  const nodeShapes = [ex(rootShape) as Quad_Subject];
  const roles = calendarRoles(nodeShapes, shapesGraph);
  return { shapesGraph, dataGraph, nodeShapes, roles };
}

const events = async (rootShape: string, window: DateWindow, resources: string[]) => {
  const { dataGraph, shapesGraph, roles } = await fixture(rootShape);
  return calendarEvents({
    resources: resources.map((name) => ex(name)),
    roles,
    dataGraph,
    shapesGraph,
    window,
    languages: ["en"],
  }).map(({ title, start, end, allDay, age }) => ({ title, start, end, allDay, age }));
};

test("calendarRoles reads the start, end, recurrence and label roles", async () => {
  const { roles } = await fixture("PersonShape");
  expect(roles.starts).toHaveLength(1);
  expect(roles.starts[0].yearly).toBe(true);
  expect(roles.ends).toHaveLength(0);
  expect(roles.labels).toHaveLength(1);
});

describe("birthday mode (st:recurrence st:Yearly)", () => {
  test("an event on the day and month of the date, with the age", async () => {
    expect(await events("PersonShape", MAY_2026, ["clara"])).toEqual([
      { title: "Clara de Vries", start: "2026-05-01", end: undefined, allDay: true, age: 36 },
    ]);
  });

  test("29 February shows on 28 February in a year without it", async () => {
    const february = (year: number) => ({ start: `${year}-02-01`, end: `${year}-03-01` });
    expect((await events("PersonShape", february(2027), ["leap"]))[0].start).toBe("2027-02-28");
    expect((await events("PersonShape", february(2028), ["leap"]))[0].start).toBe("2028-02-29");
  });

  test("a date without a year (xsd:gMonthDay) repeats without an age", async () => {
    expect(await events("PersonShape", MAY_2026, ["noyear"])).toEqual([
      {
        title: "Mila Zonderjaar",
        start: "2026-05-03",
        end: undefined,
        allDay: true,
        age: undefined,
      },
    ]);
  });

  test("a window across New Year finds the January birthday in the new year", async () => {
    const window = { start: "2026-12-28", end: "2027-01-08" };
    expect(await events("PersonShape", window, ["newyear"])).toEqual([
      { title: "Nina Nieuwjaar", start: "2027-01-02", end: undefined, allDay: true, age: 42 },
    ]);
  });

  test("no occurrences before the date itself", async () => {
    expect(await events("PersonShape", MAY_2026, ["future"])).toEqual([]);
  });
});

describe("one-off events", () => {
  test("an end date is included: the event ends the day after it", async () => {
    expect(await events("EventShape", MAY_2026, ["fair"])).toEqual([
      {
        title: "Cheese fair",
        start: "2026-04-29",
        end: "2026-05-03",
        allDay: true,
        age: undefined,
      },
    ]);
  });

  test("an xsd:dateTime keeps its time", async () => {
    expect(await events("EventShape", MAY_2026, ["meeting"])).toEqual([
      {
        title: "Planning",
        start: "2026-05-04T10:00:00",
        end: undefined,
        allDay: false,
        age: undefined,
      },
    ]);
  });

  test("an event outside the window gives nothing", async () => {
    expect(await events("EventShape", MAY_2026, ["old"])).toEqual([]);
  });
});

const sources = [
  [
    "local",
    (dataGraph: RdfStore) => ({ source: { kind: "local", store: dataGraph } as QuerySource }),
  ],
  [
    "endpoint",
    (dataGraph: RdfStore) => ({
      source: { kind: "endpoint", url: "http://endpoint.test/sparql" } as QuerySource,
      fetch: sparqlEndpointFetch(dataGraph),
    }),
  ],
] as const;

describe.each(sources)("calendarWindowQuery (%s)", (_kind, makeSource) => {
  async function inWindow(rootShape: string, window: DateWindow) {
    const { shapesGraph, dataGraph, nodeShapes, roles } = await fixture(rootShape);
    const { source, fetch } = makeSource(dataGraph) as {
      source: QuerySource;
      fetch?: typeof globalThis.fetch;
    };
    const patterns = collectionPatterns({
      rootShapes: nodeShapes,
      shapesGraph,
      compileOptions: { classGraphs: [shapesGraph] },
    });
    const query = calendarWindowQuery(patterns, roles, window)!;
    return parseInstances(await facetQueryRunner(source, { fetch })(query))
      .map((term) => term.value)
      .sort();
  }

  test("yearly dates match on day and month, whatever the year or datatype", async () => {
    // ex:future matches on day and month too; calendarEvents drops it before its birth year.
    expect(await inWindow("PersonShape", MAY_2026)).toEqual(
      [ex("clara"), ex("future"), ex("noyear")].map((term) => term.value).sort(),
    );
  });

  test("29 February is in a February without that day", async () => {
    expect(await inWindow("PersonShape", { start: "2027-02-01", end: "2027-03-01" })).toContain(
      ex("leap").value,
    );
  });

  test("a window across New Year matches December and January days", async () => {
    expect(await inWindow("PersonShape", { start: "2026-12-28", end: "2027-01-08" })).toEqual([
      ex("newyear").value,
    ]);
  });

  test("one-off events overlap the window, by their start or end", async () => {
    expect(await inWindow("EventShape", MAY_2026)).toEqual(
      [ex("fair"), ex("meeting")].map((term) => term.value).sort(),
    );
  });
});

test("the icon, depiction and classification roles show the event's resource", async () => {
  const shapesGraph = await parseRdf(
    `${queryPrefixes}
    ex:TaskShape a sh:NodeShape ; sh:targetClass ex:Task ;
      sh:property [ sh:path ex:name ; shui:propertyRole shui:LabelRole ; st:href ex:page ] ,
        [ sh:path ex:due ; shui:propertyRole st:StartDateRole ] ,
        [ sh:path ex:icon ; shui:propertyRole shui:IconRole ;
          sh:defaultValue <https://icons.example.org/task.svg> ] ,
        [ sh:path ex:photo ; shui:propertyRole shui:DepictionRole ] ,
        [ sh:path ex:kind ; shui:propertyRole shui:ClassificationRole ] .
    ex:KindShape a sh:NodeShape ; sh:targetClass ex:Kind ;
      sh:property [ sh:path ex:colour ; shui:propertyRole st:ColorRole ] .`,
    "text/turtle",
  );
  const dataGraph = await parseRdf(
    `${queryPrefixes}
    ex:urgent a ex:Kind ; rdfs:label "Urgent"@en ; ex:colour "#c00" .
    ex:task a ex:Task ; ex:name "Water the plants" ; ex:due "2026-05-04"^^xsd:date ;
      ex:photo <https://photos.example.org/plants.jpg> ; ex:kind ex:urgent ;
      ex:page <https://tasks.example.org/plants> .`,
    "text/turtle",
  );
  const [event] = calendarEvents({
    resources: [ex("task")],
    roles: calendarRoles([ex("TaskShape")], shapesGraph),
    dataGraph,
    shapesGraph,
    window: MAY_2026,
    languages: ["en"],
  });
  expect(event.title).toBe("Water the plants");
  // No icon of its own: the class-wide default.
  expect(event.icon).toBe("https://icons.example.org/task.svg");
  expect(event.depiction).toBe("https://photos.example.org/plants.jpg");
  // st:href on the label property: the event links to the task's own page.
  expect(event.href).toBe("https://tasks.example.org/plants");
  expect(event.classifications.map(({ label, color }) => ({ label, color }))).toEqual([
    { label: "Urgent", color: "#c00" },
  ]);
});
