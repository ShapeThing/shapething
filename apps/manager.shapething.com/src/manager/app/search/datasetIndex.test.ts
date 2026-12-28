import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { factory } from "../../data-model/rdf.ts";
import { datasetIndex } from "./datasetIndex.ts";

const prefixes = `
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix owl: <http://www.w3.org/2002/07/owl#> .
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix ex: <http://example.org/> .
`;
const graphs = {
  model: `ex:model a owl:Ontology ; rdfs:label "Garden model" .
    ex:Plant a owl:Class ; rdfs:label "Plant"@en, "Gewas"@nl .
    ex:height a owl:DatatypeProperty ; rdfs:label "Height"@en ; rdfs:domain ex:Plant .`,
  shapes: `ex:shapes a sh:ShapesGraph .
    ex:PlantShape a sh:NodeShape ; rdfs:label "Plant form" ; sh:targetClass ex:Plant ;
      sh:property ex:heightShape, [ sh:path rdfs:comment ; sh:name "Remarks" ] .
    ex:heightShape a sh:PropertyShape ; sh:name "How tall" ; sh:group ex:Size .
    ex:Size a sh:PropertyGroup ; rdfs:label "Measurements" .
    ex:unused a sh:PropertyShape ; sh:name "Of no shape" .`,
  data: `ex:fern a ex:Plant ; rdfs:label "Tall fern" ; rdfs:comment "Likes the shade" .
    ex:Plant rdfs:comment "Grows in the garden" .`,
  closed: `ex:secret rdfs:label "Secret fern" .`,
};
const graph = (name: string) => factory.namedNode(`http://example.org/files/${name}`);

const store = RdfStore.createDefault();
for (const [name, turtle] of Object.entries(graphs)) {
  for (const { subject, predicate, object } of new Parser({ blankNodePrefix: name }).parse(
    prefixes + turtle,
  )) {
    store.addQuad(factory.quad(subject as never, predicate as never, object as never, graph(name)));
  }
}
const search = datasetIndex(
  store,
  [
    {
      file: graph("model"),
      iri: factory.namedNode("http://example.org/model"),
      name: "Garden model",
    },
    { file: graph("shapes"), iri: factory.namedNode("http://example.org/shapes"), name: "Shapes" },
    { file: graph("data"), iri: graph("data"), name: "Data" },
  ],
  ["en"],
);
const found = (query: string) =>
  search(query).map(({ label, kind, graph, page }) => [
    label,
    kind,
    graph.replace(/^.*\//, ""),
    page?.replaceAll("http:%2F%2Fexample.org%2F", ""),
  ]);

test("finds a thing in the graph that says what it is, on its page there", () => {
  expect(found("plant")).toEqual([
    ["Plant", "kind-class", "model", "/knowledge/managed/Plant"],
    ["Plant form", "kind-shape", "shapes", "/shapes/managed/shape/PlantShape"],
  ]);
  expect(found("height")[0]).toEqual([
    "Height",
    "kind-property",
    "model",
    "/knowledge/managed/Plant/properties/height",
  ]);
  expect(found("tall fern")).toEqual([["Tall fern", "kind-resource", "data", "/data/fern"]]);
});

test("finds what a shape holds on the page of the shape, or not at all without one", () => {
  expect(found("how tall")).toEqual([
    [
      "How tall",
      "kind-property",
      "shapes",
      "/shapes/managed/shape/PlantShape/properties/heightShape",
    ],
  ]);
  expect(found("measurements")[0].slice(0, 2)).toEqual(["Measurements", "kind-group"]);
  expect(found("of no shape")).toEqual([]);
});

test("finds by a text in any language or of a blank node, and says which", () => {
  expect(search("shade")[0]).toMatchObject({ label: "Tall fern", about: "Likes the shade" });
  expect(search("ewas")[0]).toMatchObject({ label: "Plant", about: "Gewas" });
  expect(search("remarks")[0]).toMatchObject({ label: "Plant form", about: "Remarks" });
});

test("finds a graph by its name, once, and nothing in one that can't be opened", () => {
  expect(found("garden")).toEqual([
    ["Garden model", "kind-graph", "model", undefined],
    ["Plant", "kind-class", "model", "/knowledge/managed/Plant"],
  ]);
  expect(found("secret")).toEqual([]);
  expect(found(" ")).toEqual([]);
});
