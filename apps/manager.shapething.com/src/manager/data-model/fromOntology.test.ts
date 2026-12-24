import type { Quad_Subject } from "@rdfjs/types";
import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import {
  addPropertyToProfile,
  constrainingShapes,
  createClassShape,
  profileShape,
  propertyConstraints,
} from "./fromOntology.ts";
import type { DataModel } from "./loadDataModel.ts";
import { factory } from "./rdf.ts";
import { toTurtle } from "./turtle.ts";

const main = factory.namedNode("http://example.org/model#");
const imported = factory.namedNode("http://zoo.example/ontology");
const zoo = (local: string) => factory.namedNode(`http://zoo.example/${local}`);
const model = (local: string) => factory.namedNode(`http://example.org/model#${local}`);
const sh = (local: string) => factory.namedNode(`http://www.w3.org/ns/shacl#${local}`);
const prefixes = {
  zoo: "http://zoo.example/",
  sh: "http://www.w3.org/ns/shacl#",
  xsd: "http://www.w3.org/2001/XMLSchema#",
  ex: "http://example.org/model#",
};

const ontology = `
  @prefix zoo: <http://zoo.example/> .
  @prefix owl: <http://www.w3.org/2002/07/owl#> .
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  zoo:Animal a owl:Class ;
    rdfs:subClassOf [ a owl:Restriction ; owl:onProperty zoo:name ; owl:minCardinality 1 ] .
  zoo:Penguin a owl:Class ; rdfs:subClassOf zoo:Animal ,
    [ a owl:Restriction ; owl:onProperty zoo:keeper ; owl:someValuesFrom zoo:Keeper ] ,
    [ a owl:Restriction ; owl:onProperty zoo:enclosure ; owl:allValuesFrom zoo:IceEnclosure ] .
  zoo:Keeper a owl:Class .
  zoo:name a owl:DatatypeProperty , owl:FunctionalProperty ; rdfs:domain zoo:Animal ; rdfs:range xsd:string .
  zoo:nickname rdfs:subPropertyOf zoo:name .
  zoo:keeper a owl:ObjectProperty ; rdfs:domain zoo:Animal .
  zoo:enclosure a owl:ObjectProperty ; rdfs:range [ owl:unionOf ( zoo:Enclosure zoo:Pool ) ] .
  zoo:note a owl:DatatypeProperty .
  zoo:AnimalShape a sh:NodeShape ; sh:targetClass zoo:Animal ;
    sh:property [ sh:path zoo:name ; sh:minCount 1 ] .
`;

function dataModel(own = ""): DataModel {
  const store = RdfStore.createDefault();
  for (const quad of new Parser().parse(ontology)) {
    store.addQuad(factory.quad(quad.subject, quad.predicate, quad.object, imported));
  }
  for (const quad of new Parser().parse(own)) {
    store.addQuad(factory.quad(quad.subject, quad.predicate, quad.object, main));
  }
  return {
    dataModelIRI: main,
    store,
    prefixes,
    ownPrefixes: {},
    importedGraphIRIs: [imported],
    cachedGraphIRIs: [],
    unresolvableGraphIRIs: [],
  } as unknown as DataModel;
}

const constraints = (property: string, cls = "Penguin") => {
  const node = model("shape");
  return toTurtle(propertyConstraints(dataModel().store, zoo(cls), zoo(property), node), prefixes);
};

test("a datatype range, a functional property and an inherited restriction", () => {
  const turtle = constraints("name");
  expect(turtle).toContain("sh:datatype xsd:string");
  expect(turtle).toMatch(/sh:minCount 1\b/);
  expect(turtle).toMatch(/sh:maxCount 1\b/);
});

test("a super-property's range, and no counts that aren't said", () => {
  const turtle = constraints("nickname");
  expect(turtle).toContain("sh:datatype xsd:string");
  expect(turtle).not.toContain("sh:minCount");
  expect(turtle).not.toContain("sh:maxCount");
});

test("someValuesFrom as a qualified value shape, and the node kind of an object property", () => {
  const turtle = constraints("keeper");
  expect(turtle).toContain("sh:nodeKind sh:BlankNodeOrIRI");
  expect(turtle).toContain("sh:qualifiedValueShape");
  expect(turtle).toContain("sh:class zoo:Keeper");
  expect(turtle).toMatch(/sh:qualifiedMinCount 1\b/);
});

test("a union range as sh:or, allValuesFrom as sh:class", () => {
  const turtle = constraints("enclosure");
  expect(turtle).toContain("sh:or");
  expect(turtle).toContain("sh:class zoo:Enclosure");
  expect(turtle).toContain("sh:class zoo:Pool");
  expect(turtle).toContain("sh:class zoo:IceEnclosure");
});

test("a datatype property without a range is a literal", () => {
  expect(constraints("note")).toContain("sh:nodeKind sh:Literal");
});

test("a shape for a class, named after it", () => {
  const { dataModel: next, shape } = createClassShape(dataModel(), zoo("Penguin"));
  expect(shape.value).toBe("http://example.org/model#PenguinShape");
  expect(next.store.countQuads(shape, sh("targetClass"), zoo("Penguin"), main)).toBe(1);
  expect(profileShape(next, zoo("Penguin"))?.equals(shape)).toBe(true);
});

test("a shape with several properties at once, also when two share a local name", () => {
  const other = factory.namedNode("http://other.example/keeper");
  const properties = [zoo("keeper"), other, zoo("note")];
  const { dataModel: next, shape } = createClassShape(dataModel(), zoo("Penguin"), properties);
  const propertyShapes = next.store
    .getQuads(shape, sh("property"), null, main)
    .map(({ object }) => object as Quad_Subject);
  expect(propertyShapes.map(({ value }) => value).sort()).toEqual([
    "http://example.org/model#PenguinShape-keeper",
    "http://example.org/model#PenguinShape-keeper-2",
    "http://example.org/model#PenguinShape-note",
  ]);
  // One path each, and constrained as a property added on its own is.
  for (const propertyShape of propertyShapes) {
    expect(next.store.countQuads(propertyShape, sh("path"), null, main)).toBe(1);
  }
  expect(next.store.countQuads(model("PenguinShape-note"), sh("nodeKind"), sh("Literal"))).toBe(1);
});

test("a property added to the profile makes the shape when there is none, and reuses it after", () => {
  const first = addPropertyToProfile(dataModel(), zoo("Penguin"), zoo("keeper"));
  expect(first.shape.value).toBe("http://example.org/model#PenguinShape");
  expect(first.propertyShape.value).toBe("http://example.org/model#PenguinShape-keeper");
  const second = addPropertyToProfile(first.dataModel, zoo("Penguin"), zoo("note"));
  expect(second.shape.equals(first.shape)).toBe(true);
  const own = second.dataModel.store.getQuads(first.shape, sh("property"), null, main);
  expect(own).toHaveLength(2);
});

test("coverage: the property shapes of the class's and its superclasses' shapes", () => {
  const { dataModel: next } = addPropertyToProfile(dataModel(), zoo("Penguin"), zoo("keeper"));
  const subject = (constraint: { shape: Quad_Subject }) => constraint.shape.value;
  expect(constrainingShapes(next, zoo("Penguin"), zoo("keeper")).map(subject)).toEqual([
    "http://example.org/model#PenguinShape",
  ]);
  // From the imported shape for the superclass.
  expect(constrainingShapes(next, zoo("Penguin"), zoo("name")).map(subject)).toEqual([
    "http://zoo.example/AnimalShape",
  ]);
  expect(constrainingShapes(next, zoo("Penguin"), zoo("note"))).toEqual([]);
});

test("a deactivated shape doesn't count", () => {
  const model = dataModel(`
    @prefix zoo: <http://zoo.example/> .
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    zoo:AnimalShape sh:deactivated true .
  `);
  expect(constrainingShapes(model, zoo("Penguin"), zoo("name"))).toEqual([]);
});
