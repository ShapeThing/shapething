import type { NamedNode, Quad } from "@rdfjs/types";
import { DataFactory, Parser } from "n3";
import { expect, test } from "vitest";
import { changesRoles, graphRoles, isMetadataGraph, type DatasetGraph } from "./graphRoles.ts";

const base = "http://example.org/dataset/";

// A graph named after its file, its Turtle read against its own name: <> is the graph.
const graph = (name: string, turtle: string): DatasetGraph => ({
  file: DataFactory.namedNode(base + name),
  quads: new Parser({ baseIRI: base + name }).parse(
    `@prefix sh: <http://www.w3.org/ns/shacl#> .
     @prefix owl: <http://www.w3.org/2002/07/owl#> .
     @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
     @prefix skos: <http://www.w3.org/2004/02/skos/core#> .
     ${turtle}`,
  ) as Quad[],
});

const names = (terms: NamedNode[]) => terms.map((term) => term.value.slice(base.length));

const summary = (graphs: DatasetGraph[]) => {
  const { dataModels, dataGraphs } = graphRoles(graphs);
  return {
    dataModels: dataModels.map(({ file, dataGraphs }) => [names([file])[0], names(dataGraphs)]),
    dataGraphs: dataGraphs.map(({ file, shapesGraphs }) => [names([file])[0], names(shapesGraphs)]),
  };
};

const thesaurus = graph("thesaurus", `<scheme> a skos:ConceptScheme .`);

test("a shapes graph names its data graph with sh:dataGraph", () => {
  expect(
    summary([
      graph("model", `<> a owl:Ontology, sh:ShapesGraph ; sh:dataGraph <thesaurus> .`),
      thesaurus,
    ]),
  ).toEqual({
    dataModels: [["model", ["thesaurus"]]],
    dataGraphs: [["thesaurus", ["model"]]],
  });
});

test("a data graph names its shapes graph with sh:shapesGraph", () => {
  expect(
    summary([
      graph("model", `<> a sh:ShapesGraph .`),
      graph("data", `<> a sh:DataGraph ; sh:shapesGraph <model> .`),
    ]),
  ).toEqual({
    dataModels: [["model", ["data"]]],
    dataGraphs: [["data", ["model"]]],
  });
});

test("a SHACL 1.0 data graph, an owl:Ontology with sh:shapesGraph, is no data model", () => {
  expect(
    summary([
      graph("model", `<> a owl:Ontology .`),
      graph("data", `<> a owl:Ontology ; sh:shapesGraph <model> .`),
    ]),
  ).toEqual({
    dataModels: [["model", ["data"]]],
    dataGraphs: [["data", ["model"]]],
  });
});

test("a link from both sides is one link", () => {
  expect(
    summary([
      graph("model", `<> a sh:ShapesGraph ; sh:dataGraph <data> .`),
      graph("data", `<> a sh:DataGraph ; sh:shapesGraph <model> .`),
    ]),
  ).toEqual({
    dataModels: [["model", ["data"]]],
    dataGraphs: [["data", ["model"]]],
  });
});

test("a graph is linked by the IRI it declares", () => {
  expect(
    summary([
      graph(
        "model",
        `<http://example.org/model> a owl:Ontology ;
           sh:dataGraph <http://example.org/data> .`,
      ),
      graph("data", `<http://example.org/data> a sh:DataGraph .`),
    ]),
  ).toEqual({
    dataModels: [["model", ["data"]]],
    dataGraphs: [["data", ["model"]]],
  });
});

test("a typed data graph without a link is listed on its own", () => {
  expect(summary([graph("data", `<> a sh:DataGraph .`)])).toEqual({
    dataModels: [],
    dataGraphs: [["data", []]],
  });
});

test("a graph declaring no data-model type gets no role", () => {
  expect(summary([thesaurus])).toEqual({
    dataModels: [],
    dataGraphs: [],
  });
});

test("a graph typed both a shapes graph and a data graph has both roles", () => {
  // Its data is described by its own shapes: it is its own shapes graph.
  expect(summary([graph("both", `<> a sh:ShapesGraph, sh:DataGraph .`)])).toEqual({
    dataModels: [["both", []]],
    dataGraphs: [["both", ["both"]]],
  });
});

test("a link about another subject does not count", () => {
  // sh:shapesGraph on a resource in the data, not on the graph.
  expect(
    summary([
      graph("model", `<> a sh:ShapesGraph .`),
      graph("data", `<alice> sh:shapesGraph <model> .`),
    ]),
  ).toEqual({
    dataModels: [["model", []]],
    dataGraphs: [],
  });
});

// What the host reads the roles from is the files, so it has to read them again when a save may
// have changed them.
const changed = (turtle: string, side: "additions" | "deletions" = "additions") =>
  changesRoles({ additions: [], deletions: [], [side]: graph("model", turtle).quads });

test("a graph kind declared or dropped changes the roles", () => {
  expect(changed(`<> a sh:DataGraph .`)).toBe(true);
  expect(changed(`<> a owl:Ontology .`)).toBe(true);
  expect(changed(`<> a sh:ShapesGraph .`, "deletions")).toBe(true);
});

test("a link between the two sides changes the roles", () => {
  expect(changed(`<> sh:dataGraph <thesaurus> .`)).toBe(true);
  expect(changed(`<> sh:shapesGraph <model> .`)).toBe(true);
});

test("an ordinary edit does not change the roles", () => {
  // A new class is an rdf:type too, and so is everything else the manager writes.
  expect(changed(`<Person> a owl:Class ; rdfs:label "Person" .`)).toBe(false);
  expect(changed(`<PersonShape> a sh:NodeShape ; sh:targetClass <Person> .`)).toBe(false);
  expect(changed(`<> owl:imports <other> .`)).toBe(false);
});

test("only a graph that describes the dataset by its base IRI is its metadata", () => {
  const isMetadata = (turtle: string) =>
    isMetadataGraph(
      graph("graph", `@prefix dcat: <http://www.w3.org/ns/dcat#> . ${turtle}`).quads,
      base,
    );
  expect(isMetadata(`<${base}> a dcat:Dataset .`)).toBe(true);
  // A catalogue is data, also when it lists the dataset itself.
  expect(isMetadata(`<other> a dcat:Dataset .`)).toBe(false);
  expect(isMetadata(`<> a dcat:Dataset .`)).toBe(false);
  expect(isMetadata(`<> a sh:DataGraph . <${base}> a dcat:Dataset .`)).toBe(false);
  expect(isMetadata(`<> a owl:Ontology . <${base}> a dcat:Dataset .`)).toBe(false);
});
