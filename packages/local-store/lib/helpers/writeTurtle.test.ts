import type { Quad, Term } from "@rdfjs/types";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { stripRelativeTtlExtensions } from "./fileReferences.ts";
import { writeTurtle } from "./writeTurtle.ts";

const { namedNode, literal, quad } = DataFactory;
const schema = (name: string) => namedNode(`https://schema.org/${name}`);
const type = namedNode("http://www.w3.org/1999/02/22-rdf-syntax-ns#type");

// Reads the Turtle back the way LocalStore does: relative to the graph, .ttl references stripped.
const read = (turtle: string, graph: string) =>
  new Parser({ baseIRI: graph }).parse(stripRelativeTtlExtensions(turtle));

const sameQuads = (actual: Quad[], expected: Quad[]) => {
  const store = RdfStore.createDefault();
  store.addQuads(actual);
  expect(store.size).toBe(expected.length);
  for (const quad of expected)
    expect(store.countQuads(quad.subject, quad.predicate, quad.object, quad.graph)).toBe(1);
};

const contactQuads = (graph: string) => [
  quad(namedNode(graph), type, schema("Person")),
  quad(namedNode(graph), schema("name"), literal("Ada Lovelace")),
  quad(namedNode(graph), schema("knows"), namedNode(graph.replace(/[^/]+$/, "charles"))),
  quad(namedNode(graph), schema("subjectOf"), namedNode(`${graph}#card`)),
  quad(
    namedNode(`${graph}#card`),
    schema("about"),
    namedNode(graph.replace(/contacts\/.*$/, "contact-shape#Contact")),
  ),
  quad(namedNode(graph), schema("alternateName"), literal("Ada", "en")),
];

for (const graph of ["file:///book/contacts/ada", "https://example.com/book/contacts/ada"]) {
  test(`writes IRIs relative to a ${graph.split(":")[0]}: graph, and they read back the same`, async () => {
    const quads = contactQuads(graph);
    const turtle = await writeTurtle(quads, graph, { schema: "https://schema.org/" });

    expect(turtle).toContain("<> a schema:Person");
    expect(turtle).toContain("<charles>");
    expect(turtle).toContain("<#card>");
    expect(turtle).toContain("<../contact-shape#Contact>");
    expect(turtle).not.toContain(".invalid");
    sameQuads(read(turtle, graph), quads);
  });
}

test("a file: graph's file: prefixes and datatypes are written and read back", async () => {
  const graph = "file:///book/vocab";
  const quads = [
    quad(
      namedNode(`${graph}#Thing`),
      namedNode(`${graph}#size`),
      literal("3", namedNode(`${graph}#unit`)),
    ),
  ];
  const turtle = await writeTurtle(quads, graph, { v: `${graph}#` });
  expect(turtle).toContain(`@prefix v: <${graph}#> .`);
  expect(turtle).toContain("v:Thing v:size");
  sameQuads(read(turtle, graph), quads);
});

test("an IRI of a .ttl file and an IRI of another origin stay absolute", async () => {
  const graph = "file:///book/contacts/ada";
  const quads = [
    quad(namedNode(graph), schema("url"), namedNode("file:///book/notes.ttl")),
    quad(namedNode(graph), schema("sameAs"), namedNode("https://example.com/ada")),
    quad(namedNode(graph), schema("image"), namedNode("file://server/share/ada.png")),
  ];
  const turtle = await writeTurtle(quads, graph, {});
  expect(turtle).toContain("<file:///book/notes.ttl>");
  expect(turtle).toContain("<https://example.com/ada>");
  expect(turtle).toContain("<file://server/share/ada.png>");
  sameQuads(read(turtle, graph), quads);
});

test("the default graph is written with absolute IRIs", async () => {
  const quads = [quad(namedNode("file:///book/a"), schema("name"), literal("A"))];
  const turtle = await writeTurtle(quads, undefined, {});
  expect(turtle).toContain("<file:///book/a>");
});

test("reifiers read back the same, those without an IRI written behind their statement", async () => {
  const graph = "https://example.com/book/quotes";
  const quads = read(
    `@prefix ex: <https://example.com/ns#> .
    <#one> a ex:Quote ; ex:saidBy ex:ada {| ex:source "Notes" ; ex:pages ( 1 2 ) |} {| ex:source [ ex:title "Diary" ] |}, ex:charles .
    <#two> ex:saidBy ex:ada ~ ex:proof . ex:proof ex:source "Letter" .
    [] ex:saidBy ex:ada {| ex:source "Interview" |} .
    <#three> ex:saidBy ex:ada ~ {| ex:source "Radio" |}, ex:charles ~ .`,
    graph,
  );
  const turtle = await writeTurtle(quads, graph, { ex: "https://example.com/ns#" });
  expect(turtle.match(/\{\|/g)?.length).toBeGreaterThanOrEqual(2);
  const back = read(turtle, graph);
  expect(back).toHaveLength(quads.length);
  // N3's types leave triple terms out of the objects.
  const reified = back
    .map(({ object }) => object as Term)
    .filter((term) => term.termType === "Quad");
  expect(reified.map(({ object }) => object.value).sort()).toEqual(
    ["ada", "ada", "ada", "ada", "ada", "charles"].map((name) => `https://example.com/ns#${name}`),
  );
});
