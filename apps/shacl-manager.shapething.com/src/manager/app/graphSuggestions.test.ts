import type { Quad, Term } from "@rdfjs/types";
import { DataFactory, Parser } from "n3";
import { expect, test } from "vitest";
import { withGraphSearchValues } from "./graphSuggestions.ts";

const { namedNode } = DataFactory;

const SH = "http://www.w3.org/ns/shacl#";
const ST = "http://shapething.com/";
const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
const RDFS = "http://www.w3.org/2000/01/rdf-schema#";
const META = "http://shapething.com/shacl-manager/named-graph-meta#namedGraph";

// The named graph shape as namedGraph.ttl declares it: sh:dataGraph and sh:shapesGraph are already
// fields there, with no search values of their own.
const turtle = `@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix st: <http://shapething.com/> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix meta: <http://shapething.com/shacl-manager/named-graph-meta#> .

meta:namedGraph
    sh:property [
        sh:path sh:dataGraph ;
        sh:nodeKind sh:IRI ;
    ] ;
    sh:property [
        sh:path sh:shapesGraph ;
        sh:nodeKind sh:IRI ;
    ] .`;

const parse = (text: string) => new Parser().parse(text) as Quad[];

const rdf = (local: string) => `${RDF}${local}`;

// Walks an rdf:List (rdf:first/rdf:rest) from its head to the members.
function listMembers(quads: Quad[], head: Term): Term[] {
  const members: Term[] = [];
  const nil = namedNode(rdf("nil"));
  for (let node: Term | undefined = head; node && !node.equals(nil);) {
    const first = quads.find(
      (quad) => quad.subject.equals(node!) && quad.predicate.value === rdf("first"),
    );
    const rest: Quad | undefined = quads.find(
      (quad) => quad.subject.equals(node!) && quad.predicate.value === rdf("rest"),
    );
    if (!first) break;
    members.push(first.object);
    node = rest?.object;
  }
  return members;
}

// The st:searchValues groups of every property shape of the named graph shape with `path`: each as
// its group label and its IRIs.
function searchValuesFor(quads: Quad[], path: string): { label?: string; values: string[] }[] {
  const propertyShapes = quads
    .filter((quad) => quad.subject.value === META && quad.predicate.value === `${SH}property`)
    .map((quad) => quad.object);
  return propertyShapes.flatMap((shape) => {
    const hasPath = quads.some(
      (quad) =>
        quad.subject.equals(shape) &&
        quad.predicate.value === `${SH}path` &&
        quad.object.value === path,
    );
    if (!hasPath) return [];
    return quads
      .filter((quad) => quad.subject.equals(shape) && quad.predicate.value === `${ST}searchValues`)
      .map((quad) => {
        const group = quad.object;
        const label = quads.find(
          (other) =>
            other.subject.equals(group) &&
            other.predicate.value === `${RDFS}label` &&
            other.object.termType === "Literal",
        )?.object.value;
        const values = quads
          .filter((other) => other.subject.equals(group) && other.predicate.value === rdf("value"))
          .flatMap((other) => listMembers(quads, other.object))
          .map((term) => term.value);
        return { ...(label !== undefined && { label }), values };
      });
  });
}

test("withGraphSearchValues - leaves the shapes unchanged without a graph to offer", () => {
  expect(withGraphSearchValues(turtle, [], "Project graphs")).toBe(turtle);
});

test("withGraphSearchValues - offers the graphs on both link fields, merging with their own property shapes", () => {
  const graphs = [
    { iri: namedNode("http://example.org/project/data"), label: "Data" },
    { iri: namedNode("http://example.org/project/model") },
  ];
  const quads = parse(withGraphSearchValues(turtle, graphs, "Project graphs"));

  // Each field keeps its own sh:nodeKind sh:IRI property shape and gains a co-path search source.
  const expected = [
    {
      label: "Project graphs",
      values: ["http://example.org/project/data", "http://example.org/project/model"],
    },
  ];
  expect(searchValuesFor(quads, `${SH}dataGraph`)).toEqual(expected);
  expect(searchValuesFor(quads, `${SH}shapesGraph`)).toEqual(expected);
  // The graph that has a label is named by it; one without stays unnamed (shown by its IRI).
  const labels = quads
    .filter((quad) => quad.predicate.value === `${RDFS}label`)
    .map((quad) => [quad.subject.value, (quad.object as { value: string }).value]);
  expect(labels).toContainEqual(["http://example.org/project/data", "Data"]);
  expect(labels.some(([subject]) => subject === "http://example.org/project/model")).toBe(false);
});
