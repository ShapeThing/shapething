import type { NamedNode, Quad } from "@rdfjs/types";
import { DataFactory, Parser } from "n3";
import { expect, test } from "vitest";
import { graphRoles, type ProjectGraph } from "./graphRoles.ts";

const base = "http://example.org/project/";

// A graph named after its file, its Turtle read against its own name: <> is the graph.
const graph = (name: string, turtle: string): ProjectGraph => ({
  file: DataFactory.namedNode(base + name),
  quads: new Parser({ baseIRI: base + name }).parse(
    `@prefix sh: <http://www.w3.org/ns/shacl#> .
     @prefix owl: <http://www.w3.org/2002/07/owl#> .
     @prefix skos: <http://www.w3.org/2004/02/skos/core#> .
     ${turtle}`,
  ) as Quad[],
});

const names = (terms: NamedNode[]) => terms.map((term) => term.value.slice(base.length));

const summary = (graphs: ProjectGraph[]) => {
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

test("a graph declaring nothing stays a data model", () => {
  expect(summary([thesaurus])).toEqual({
    dataModels: [["thesaurus", []]],
    dataGraphs: [],
  });
});

test("a graph typed both a shapes graph and a data graph has both roles", () => {
  expect(summary([graph("both", `<> a sh:ShapesGraph, sh:DataGraph .`)])).toEqual({
    dataModels: [["both", []]],
    dataGraphs: [["both", []]],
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
    dataModels: [
      ["model", []],
      ["data", []],
    ],
    dataGraphs: [],
  });
});
