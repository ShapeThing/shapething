import { DataFactory } from "rdf-data-factory";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import type { TreeNode } from "../data-model/tree.ts";
import { classPropertyTree, inheritedPropertyTrees, loadPropertyIndex } from "./propertyIndex.ts";

const factory = new DataFactory();
const iri = (value: string) => factory.namedNode(`http://example.org/${value}`);
const rdfs = (local: string) => factory.namedNode(`http://www.w3.org/2000/01/rdf-schema#${local}`);
const graph = iri("graph");

// Concept: relation (domain Concept) > broader > broaderGeneric, relation > related; inScheme has
// the domain itself; mappingRelation is a sub-property of relation that also says domain Concept, so
// it shows only below relation. loopA <-> loopB is a subPropertyOf cycle below relation. Scheme's
// hasTop has nothing to do with Concept.
const store = RdfStore.createDefault();
const triples: [string, string, string][] = [
  ["relation", "domain", "Concept"],
  ["broader", "subPropertyOf", "relation"],
  ["broaderGeneric", "subPropertyOf", "broader"],
  ["related", "subPropertyOf", "relation"],
  ["inScheme", "domain", "Concept"],
  ["mappingRelation", "subPropertyOf", "relation"],
  ["mappingRelation", "domain", "Concept"],
  ["loopA", "subPropertyOf", "relation"],
  ["loopA", "subPropertyOf", "loopB"],
  ["loopB", "subPropertyOf", "loopA"],
  ["hasTop", "domain", "Scheme"],
];
for (const [s, p, o] of triples) store.addQuad(factory.quad(iri(s), rdfs(p), iri(o), graph));

const shape = (nodes: TreeNode[]): unknown[] =>
  nodes.map(({ term, children }) => {
    const name = term.value.replace("http://example.org/", "");
    return children.length > 0 ? { [name]: shape(children) } : name;
  });

test("a class's properties, with sub-properties nested and cycles cut", async () => {
  const index = await loadPropertyIndex({ store, dataModelIRI: iri("dataModel") });
  expect(shape(classPropertyTree(index, iri("Concept")))).toEqual([
    "inScheme",
    {
      relation: [
        { broader: ["broaderGeneric"] },
        { loopA: ["loopB"] },
        "mappingRelation",
        "related",
      ],
    },
  ]);
  expect(shape(classPropertyTree(index, iri("Scheme")))).toEqual(["hasTop"]);
  expect(classPropertyTree(index, iri("Nothing"))).toEqual([]);
});

// schema.org's domainIncludes, in an import only, and only for a property without an rdfs:domain.
test("schema:domainIncludes is the fallback domain in an import", async () => {
  const dataModelIRI = iri("dataModel");
  const includes = factory.namedNode("https://schema.org/domainIncludes");
  const store = RdfStore.createDefault();
  const quads: [string, string, string, typeof graph][] = [
    ["name", "includes", "Person", graph],
    ["name", "includes", "Place", graph],
    ["typed", "includes", "Person", graph],
    ["typed", "domain", "Agent", graph],
    ["own", "includes", "Person", dataModelIRI],
  ];
  for (const [s, p, o, g] of quads) {
    store.addQuad(factory.quad(iri(s), p === "includes" ? includes : rdfs(p), iri(o), g));
  }
  const index = await loadPropertyIndex({ store, dataModelIRI });
  expect(shape(classPropertyTree(index, iri("Person")))).toEqual(["name"]);
  expect(shape(classPropertyTree(index, iri("Place")))).toEqual(["name"]);
  expect(shape(classPropertyTree(index, iri("Agent")))).toEqual(["typed"]);
});

// ISO-THES's status: `rdfs:domain [ owl:unionOf ( Concept Label ) ]`, about either one.
test("a union domain lists the property on each of its members", async () => {
  const owl = (local: string) => factory.namedNode(`http://www.w3.org/2002/07/owl#${local}`);
  const rdf = (local: string) =>
    factory.namedNode(`http://www.w3.org/1999/02/22-rdf-syntax-ns#${local}`);
  const [union, list, rest] = ["union", "list", "rest"].map((id) => factory.blankNode(id));
  const store = RdfStore.createDefault();
  for (const quad of [
    factory.quad(iri("status"), rdfs("domain"), union, graph),
    factory.quad(union, owl("unionOf"), list, graph),
    factory.quad(list, rdf("first"), iri("Concept"), graph),
    factory.quad(list, rdf("rest"), rest, graph),
    factory.quad(rest, rdf("first"), iri("Label"), graph),
    factory.quad(rest, rdf("rest"), rdf("nil"), graph),
  ]) {
    store.addQuad(quad);
  }
  const index = await loadPropertyIndex({ store, dataModelIRI: iri("dataModel") });
  expect(shape(classPropertyTree(index, iri("Concept")))).toEqual(["status"]);
  expect(shape(classPropertyTree(index, iri("Label")))).toEqual(["status"]);
  expect(shape(classPropertyTree(index, union))).toEqual(["status"]);
});

// Puppy ≡ Dog ∩ …, Dog ⊑ Animal: Puppy inherits Dog's and Animal's properties, nearest first,
// each once. Animal's `name` is also Dog's, so it shows under Dog only.
test("inherited properties, per superclass, nearest first and each once", async () => {
  const owl = (local: string) => factory.namedNode(`http://www.w3.org/2002/07/owl#${local}`);
  const rdf = (local: string) =>
    factory.namedNode(`http://www.w3.org/1999/02/22-rdf-syntax-ns#${local}`);
  const [young, list, rest] = ["young", "list", "rest"].map((id) => factory.blankNode(id));
  const store = RdfStore.createDefault();
  const quads: [string, string, string][] = [
    ["Dog", "subClassOf", "Animal"],
    ["bark", "domain", "Dog"],
    ["name", "domain", "Dog"],
    ["name", "domain", "Animal"],
    ["age", "domain", "Animal"],
    ["fur", "domain", "Puppy"],
  ];
  for (const [s, p, o] of quads) store.addQuad(factory.quad(iri(s), rdfs(p), iri(o), graph));
  for (const quad of [
    factory.quad(iri("Puppy"), owl("equivalentClass"), young, graph),
    factory.quad(young, owl("intersectionOf"), list, graph),
    factory.quad(list, rdf("first"), iri("Dog"), graph),
    factory.quad(list, rdf("rest"), rest, graph),
    factory.quad(rest, rdf("first"), iri("Young"), graph),
    factory.quad(rest, rdf("rest"), rdf("nil"), graph),
  ]) {
    store.addQuad(quad);
  }
  const index = await loadPropertyIndex({ store, dataModelIRI: iri("dataModel") });
  expect(shape(classPropertyTree(index, iri("Puppy")))).toEqual(["fur"]);
  expect(
    inheritedPropertyTrees(index, store, iri("Puppy")).map(({ from, nodes }) => [
      from.value.replace("http://example.org/", ""),
      shape(nodes),
    ]),
  ).toEqual([
    ["Dog", ["bark", "name"]],
    ["Animal", ["age"]],
  ]);
});
