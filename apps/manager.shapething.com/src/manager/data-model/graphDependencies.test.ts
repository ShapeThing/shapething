import { DataFactory, Parser } from "n3";
import { expect, test } from "vitest";
import type { Quad } from "@rdfjs/types";
import { graphDependencies, graphPrefix, importsReach } from "./graphDependencies.ts";
import type { DatasetGraph } from "./graphRoles.ts";

const base = "http://example.org/dataset/";
const graph = (name: string, turtle: string): DatasetGraph => ({
  file: DataFactory.namedNode(base + name),
  quads: new Parser({ baseIRI: base + name }).parse(
    `@prefix sh: <http://www.w3.org/ns/shacl#> . @prefix owl: <http://www.w3.org/2002/07/owl#> .
     @prefix ex: <http://example.org/id/> . ${turtle}`,
  ) as Quad[],
});
const summary = (...graphs: DatasetGraph[]) =>
  graphDependencies(graphs).map(({ from, to, imports, shapes, terms }) =>
    [
      `${from.value.replace(base, "")} > ${to.value.replace(base, "")}`,
      imports && "imports",
      shapes && "shapes",
      terms && `${terms} terms`,
    ]
      .filter(Boolean)
      .join(", "),
  );

test("an import is found by the IRI the other graph declares, or its own name", () => {
  expect(
    summary(
      graph("a", `<> a owl:Ontology ; owl:imports <http://example.org/onto>, <c>, <> .`),
      graph("b", `<http://example.org/onto> a owl:Ontology .`),
      graph("c", `ex:x ex:y "z" .`),
    ),
  ).toEqual(["a > b, imports", "a > c, imports"]);
});

test("an import from outside the dataset keeps its IRI", () => {
  expect(summary(graph("a", `<> owl:imports <http://elsewhere.example/v> .`))).toEqual([
    "a > http://elsewhere.example/v, imports",
  ]);
});

test("a link between shapes and data counts from the side that makes it", () => {
  expect(
    summary(
      graph("shapes", `<> a sh:ShapesGraph ; sh:dataGraph <data> .`),
      graph("data", `<> a sh:DataGraph .`),
      graph("other", `<> a sh:DataGraph ; sh:shapesGraph <shapes> .`),
    ),
  ).toEqual(["shapes > data, shapes", "other > shapes, shapes"]);
});

test("the things of another graph count once each, imported or not", () => {
  expect(
    summary(
      graph("model", `ex:Dish a owl:Class . ex:by a owl:ObjectProperty .`),
      graph("cooks", `ex:ann a ex:Cook . ex:bob a ex:Cook .`),
      graph(
        "dishes",
        `<> owl:imports <model> . ex:soup a ex:Dish ; ex:by ex:ann . ex:pie a ex:Dish ; ex:by ex:ann .`,
      ),
    ),
  ).toEqual(["dishes > model, imports, 2 terms", "dishes > cooks, 1 terms"]);
});

test("what a graph describes itself is no link, nor is a mention of another graph", () => {
  expect(
    summary(
      graph("a", `ex:x a ex:T . <> ex:about <b> .`),
      graph("b", `<> a owl:Ontology . ex:x a ex:T .`),
    ),
  ).toEqual([]);
});

test("a graph has what its imports import, also when they go round", () => {
  const graphs = [
    graph("a", `<> owl:imports <b> .`),
    graph("b", `<> owl:imports <c> .`),
    graph("c", `<> owl:imports <a> .`),
    graph("d", `<> sh:shapesGraph <a> .`),
  ];
  const reaches = importsReach(graphDependencies(graphs));
  const [a, b, c, d] = graphs.map(({ file }) => file);
  expect(reaches(a!, c!)).toBe(true);
  expect(reaches(c!, b!)).toBe(true);
  expect(reaches(a!, d!)).toBe(false);
  expect(reaches(d!, a!)).toBe(false);
});

test("a graph has the prefix of its namespace, a declared one first", () => {
  const known = {
    skos: "http://www.w3.org/2004/02/skos/core#",
    dcterms: "http://purl.org/dc/terms/",
  };
  const declared = { "": "http://example.org/model#", dct: "http://purl.org/dc/terms/" };
  const prefix = (iri: string) => graphPrefix(DataFactory.namedNode(iri), declared, known)?.prefix;
  expect(prefix("http://www.w3.org/2004/02/skos/core")).toBe("skos");
  expect(prefix("http://purl.org/dc/terms/")).toBe("dct");
  expect(prefix("http://example.org/model")).toBeUndefined();
  expect(prefix("http://www.w3.org/2004/02/skos")).toBeUndefined();
});

test("the things a SPARQL query names count, by the prefixes it is declared with", () => {
  expect(
    summary(
      graph("allergens", `<allergens#gluten> a ex:Allergen . <allergens#nuts> a ex:Allergen .`),
      graph(
        "declarations",
        `<> sh:declare [ sh:prefix "al" ; sh:namespace "${base}allergens#" ] .`,
      ),
      graph(
        "shapes",
        `<> owl:imports <declarations> .
         ex:check sh:prefixes <> ; sh:select "SELECT $this { $this ex:has al:gluten }" .
         ex:rule sh:construct "CONSTRUCT { $this ex:has <${base}allergens#nuts> } { }" .
         ex:text ex:note "al:gluten" .`,
      ),
    ),
  ).toEqual(["shapes > declarations, imports", "shapes > allergens, 2 terms"]);
});
