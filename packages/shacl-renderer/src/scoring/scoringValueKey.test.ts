import type { Term } from "@rdfjs/types";
import { expect, test } from "vite-plus/test";
import { factory } from "@/helpers/factory.ts";
import { RdfStore } from "rdf-stores";
import { ex, xsd } from "@/helpers/namespaces.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { termKey } from "@/helpers/termKey.ts";
import { scoringValueKey } from "@/scoring/helpers.ts";
import { select } from "@/scoring/score.ts";
import { getScoringGraph } from "@/widgets/registry.ts";

const { literal, namedNode } = factory;

// Values of every kind the bundled viewers tell apart: strings in and out of a language, numbers,
// dates (well-formed or not), IRIs and literals with and without an image file extension.
const values: Term[] = [
  literal("Ada"),
  literal("Bob"),
  literal("J. Doe"),
  literal("Ada", "nl"),
  literal("Lorem ipsum", "nl"),
  literal("Ada", "en"),
  literal("photo.jpg"),
  literal("other.jpg"),
  literal("photo.PNG"),
  literal("photo.jpg", "nl"),
  literal("12", xsd("integer")),
  literal("13", xsd("integer")),
  literal("twelve", xsd("integer")),
  literal("1815-12-10", xsd("date")),
  literal("1852-11-27", xsd("date")),
  literal("not a date", xsd("date")),
  literal("--12-10", xsd("gMonthDay")),
  namedNode("http://example.org/ada"),
  namedNode("http://example.org/bob"),
  namedNode("http://example.org/ada.jpg"),
  namedNode("http://example.org/photos/bob.jpg"),
  namedNode("http://example.org/ada.jpg?width=100"),
  namedNode("mailto:ada@example.org"),
  factory.blankNode("address1"),
  factory.blankNode("address2"),
];

// Some of the IRIs and blank nodes above occur in the data graph - as a subject or an object -
// some don't: validation step 2 rejects the latter for every shui:dataGraphShape, so that is part
// of the key.
const dataGraph = RdfStore.createDefault();
const p = namedNode("http://example.org/p");
dataGraph.addQuad(
  factory.quad(namedNode("http://example.org/ada"), p, namedNode("http://example.org/bob")),
);
dataGraph.addQuad(
  factory.quad(namedNode("http://example.org/ada.jpg"), p, namedNode("http://example.org/eve.jpg")),
);
dataGraph.addQuad(factory.quad(factory.blankNode("address1"), p, literal("x")));

test("values with the same key get the same widget from the bundled viewers", async () => {
  const scoringGraph = await getScoringGraph("view");
  const shapesGraph = await parseRdf(
    `@prefix sh: <http://www.w3.org/ns/shacl#> .
     <http://example.org/property> a sh:PropertyShape ; sh:path <http://example.org/p> .`,
    "text/turtle",
  );
  const byKey = new Map<string, { value: Term; widget?: string }[]>();
  for (const value of values) {
    const widget = await select({
      focusNode: value,
      dataGraph,
      shapeNode: ex("property"),
      shapesGraph,
      scoringGraph,
      mode: "view",
      isImplemented: () => true,
      report: () => {},
    });
    const key = scoringValueKey(value, scoringGraph, dataGraph);
    byKey.set(key, [...(byKey.get(key) ?? []), { value, widget: widget?.value }]);
  }
  for (const group of byKey.values()) {
    expect(new Set(group.map(({ widget }) => widget)).size, termKey(group[0].value)).toBe(1);
  }
  // And values do share keys: that is what saves the scoring.
  expect(byKey.size).toBeLessThan(values.length);
});

test("the bundled viewers' key keeps the kind and the file extension, not the text", async () => {
  const scoringGraph = await getScoringGraph("view");
  const key = (value: Term) => scoringValueKey(value, scoringGraph, dataGraph);
  expect(key(literal("Ada", "nl"))).toBe(key(literal("Lorem ipsum", "nl")));
  expect(key(literal("photo.jpg"))).toBe(key(literal("other.jpg")));
  expect(key(literal("photo.jpg"))).not.toBe(key(literal("Ada")));
  // Neither occurs in the data graph (see validation step 2).
  expect(key(namedNode("http://example.org/carl.jpg"))).toBe(
    key(namedNode("http://example.org/photos/bob.jpg")),
  );
  expect(key(namedNode("http://example.org/ada.jpg"))).not.toBe(
    key(namedNode("http://example.org/ada")),
  );
  // sh:datatype also checks the lexical form, so a malformed date is scored apart.
  expect(key(literal("1815-12-10", xsd("date")))).toBe(key(literal("1852-11-27", xsd("date"))));
  expect(key(literal("1815-12-10", xsd("date")))).not.toBe(key(literal("not a date", xsd("date"))));
});

const scoringGraphWith = (dataGraphShape: string) =>
  parseRdf(
    `@prefix sh: <http://www.w3.org/ns/shacl#> .
     @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
     @prefix ex: <http://example.org/> .
     ex:score a shui:WidgetScore ; shui:widget ex:Widget ; shui:score 10 ;
       shui:dataGraphShape ex:shape .
     ex:shape a sh:NodeShape ; ${dataGraphShape} .`,
    "text/turtle",
  );

test("a rule that looks at more than the kind or the extension keys by the value itself", async () => {
  for (const shape of [
    // Its lexical form.
    `sh:pattern "^mailto:"`,
    `sh:minLength 3`,
    `sh:in ( "Ada" "Bob" )`,
    // An extension test, but with flag m: $ also matches before a line break.
    `sh:pattern "\\\\.(jpg|png)$" ; sh:flags "m"`,
    // Triples about it in the data graph.
    `sh:class ex:Person`,
  ]) {
    const scoringGraph = await scoringGraphWith(shape);
    const key = (value: Term) => scoringValueKey(value, scoringGraph, dataGraph);
    expect(key(literal("Ada")), shape).toBe(termKey(literal("Ada")));
    expect(key(literal("Ada")), shape).not.toBe(key(literal("Bob")));
  }
});

test("an extension test keeps the extension, a kind test only the kind", async () => {
  const extension = await scoringGraphWith(`sh:pattern "\\\\.(jpg|png)$" ; sh:flags "i"`);
  const kind = await scoringGraphWith(`sh:nodeKind sh:Literal`);
  const key = (graph: Awaited<typeof kind>, value: Term) =>
    scoringValueKey(value, graph, dataGraph);
  expect(key(extension, literal("a.jpg"))).toBe(key(extension, literal("b.jpg")));
  expect(key(extension, literal("a.jpg"))).not.toBe(key(extension, literal("a.png")));
  expect(key(extension, literal("Ada"))).toBe(key(extension, literal("Bob")));
  expect(key(kind, literal("a.jpg"))).toBe(key(kind, literal("Ada")));
  expect(key(kind, literal("Ada"))).not.toBe(key(kind, namedNode("http://example.org/ada")));
});

test("an IRI or blank node is keyed apart by whether it occurs in the data graph", async () => {
  const scoringGraph = await getScoringGraph("view");
  const key = (value: Term) => scoringValueKey(value, scoringGraph, dataGraph);
  // ada.jpg occurs as a subject, eve.jpg only as an object: both occur; carl.jpg doesn't.
  expect(key(namedNode("http://example.org/ada.jpg"))).toBe(
    key(namedNode("http://example.org/eve.jpg")),
  );
  expect(key(namedNode("http://example.org/ada.jpg"))).not.toBe(
    key(namedNode("http://example.org/carl.jpg")),
  );
  expect(key(factory.blankNode("address1"))).not.toBe(key(factory.blankNode("address2")));
});
