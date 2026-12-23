import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { factory, termKey } from "../data-model/rdf.ts";
import { detailsOf, ancestorsOf, branchesBelow, graphOf, levelOf } from "./queries.ts";
import { hierarchiesOf } from "./roles.ts";

const prefixes = `@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix dct: <http://purl.org/dc/terms/> .
  @prefix sh: <http://www.w3.org/ns/shacl#> . @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
  @prefix st: <http://shapething.com/> . @prefix ex: <http://example.org/> .`;

const parse = (turtle: string) => {
  const store = RdfStore.createDefault();
  for (const quad of new Parser().parse(prefixes + turtle)) store.addQuad(quad);
  return store;
};

const ex = (name: string) => factory.namedNode(`http://example.org/${name}`);

// The concept scheme is pointed at by a classification role but titled by its own shape's
// shui:LabelRole (skos:prefLabel|dct:title), not the concepts' label path (skos:prefLabel alone).
const shape = parse(`
  ex:ConceptShape sh:targetClass skos:Concept ; sh:property ex:broader, ex:inScheme .
  ex:broader sh:path skos:broader ; shui:propertyRole st:ParentRole .
  ex:inScheme sh:path skos:inScheme ; shui:propertyRole shui:ClassificationRole ;
    sh:class skos:ConceptScheme .
  ex:SchemeShape sh:targetClass skos:ConceptScheme ; sh:property ex:schemeLabel .
  ex:schemeLabel sh:path [ sh:alternativePath ( skos:prefLabel dct:title ) ] ;
    shui:propertyRole shui:LabelRole .`);

const [hierarchy] = hierarchiesOf(shape);

// The label the row shows for a chip is picked by language (see details.ts), so it comes as every
// label of the value; here, the scheme's own dct:title, not a concept's skos:prefLabel.
const chips = (details: Awaited<ReturnType<typeof detailsOf>>, name: string) =>
  (details.get(termKey(ex(name)))?.classifications ?? [])
    .map(({ term, labels }) => [term.value, labels.map(({ value }) => value)])
    .sort(([a], [b]) => String(a).localeCompare(String(b)));

test("detailsOf() gives a row every shui:ClassificationRole value with its own shape's label", async () => {
  const data = parse(`
    ex:tech a skos:ConceptScheme ; dct:title "Technology"@en .
    ex:ds a skos:ConceptScheme ; dct:title "Data Science"@en .
    ex:ai a skos:Concept ; skos:prefLabel "AI"@en ; skos:inScheme ex:tech, ex:ds .
    ex:plain a skos:Concept ; skos:prefLabel "Plain"@en .`);

  const details = await detailsOf(data, hierarchy!, [ex("ai"), ex("plain")]);

  expect(chips(details, "ai")).toEqual([
    ["http://example.org/ds", ["Data Science"]],
    ["http://example.org/tech", ["Technology"]],
  ]);
  expect(chips(details, "plain")).toEqual([]);
});

test("detailsOf() states the same shui:ClassificationRole value once, both ways found", async () => {
  const data = parse(`
    ex:tech a skos:ConceptScheme ; dct:title "Technology"@en .
    ex:ai a skos:Concept ; skos:prefLabel "AI"@en ; skos:inScheme ex:tech, ex:tech .`);

  const details = await detailsOf(data, hierarchy!, [ex("ai")]);

  expect(chips(details, "ai")).toEqual([["http://example.org/tech", ["Technology"]]]);
});

test("graphOf() gives the graph every member, the links between them and their labels", async () => {
  const data = parse(`
    ex:cs a skos:Concept ; skos:prefLabel "Computer science"@en .
    ex:ai a skos:Concept ; skos:prefLabel "AI"@en ; skos:broader ex:cs .`);

  const { index, details } = await graphOf(data, hierarchy!, "");

  expect([...index.nodes.keys()].sort()).toEqual([ex("ai"), ex("cs")].map(termKey).sort());
  expect(index.links.map(({ node, above }) => [node.value, above.value])).toEqual([
    [ex("ai").value, ex("cs").value],
  ]);
  expect(index.roots.map((term) => term.value)).toEqual([ex("cs").value]);
  expect(details.get(termKey(ex("ai")))?.labels.map(({ value }) => value)).toEqual(["AI"]);
});

// A shapes graph with no parent or child role: its target classes are one flat list, every member
// a root with nothing below it.
test("levelOf() lists a flat hierarchy's members on one level, none below another", async () => {
  const [flat] = hierarchiesOf(
    parse(`
      ex:ConceptShape sh:targetClass skos:Concept ; sh:property ex:conceptLabel .
      ex:conceptLabel sh:path skos:prefLabel ; shui:propertyRole shui:LabelRole .`),
  );
  const data = parse(`
    ex:ai a skos:Concept ; skos:prefLabel "AI"@en ; skos:broader ex:cs .
    ex:cs a skos:Concept ; skos:prefLabel "Computer science"@en .`);

  const rows = await levelOf(data, flat!, "en", "");

  expect(flat?.up).toBeUndefined();
  expect(rows.map(({ term, hasChildren }) => [term.value, hasChildren])).toEqual([
    [ex("ai").value, false],
    [ex("cs").value, false],
  ]);
});

test("ancestorsOf() gives the path to a node, root first, without the node itself", async () => {
  const data = parse(`
    ex:cs a skos:Concept ; skos:prefLabel "Computer science"@en .
    ex:ai a skos:Concept ; skos:prefLabel "AI"@en ; skos:broader ex:cs .
    ex:ml a skos:Concept ; skos:prefLabel "ML"@en ; skos:broader ex:ai .`);

  const path = await ancestorsOf(data, hierarchy!, ex("ml"));

  expect(path.map((term) => term.value)).toEqual([ex("cs").value, ex("ai").value]);
});

test("ancestorsOf() is empty for a root, a node outside the hierarchy and a flat hierarchy", async () => {
  const data = parse(`
    ex:cs a skos:Concept ; skos:prefLabel "Computer science"@en .
    ex:other a ex:Thing .`);
  const [flat] = hierarchiesOf(
    parse(`
      ex:ConceptShape sh:targetClass skos:Concept ; sh:property ex:conceptLabel .
      ex:conceptLabel sh:path skos:prefLabel ; shui:propertyRole shui:LabelRole .`),
  );

  expect(await ancestorsOf(data, hierarchy!, ex("cs"))).toEqual([]);
  expect(await ancestorsOf(data, hierarchy!, ex("other"))).toEqual([]);
  expect(await ancestorsOf(data, flat!, ex("cs"))).toEqual([]);
});

test("ancestorsOf() follows one parent when a node has several", async () => {
  const data = parse(`
    ex:a a skos:Concept ; skos:prefLabel "A"@en .
    ex:b a skos:Concept ; skos:prefLabel "B"@en .
    ex:x a skos:Concept ; skos:prefLabel "X"@en ; skos:broader ex:a, ex:b .`);

  const path = await ancestorsOf(data, hierarchy!, ex("x"));

  expect(path).toHaveLength(1);
  expect([ex("a").value, ex("b").value]).toContain(path[0]!.value);
});

test("branchesBelow gives the path to every branch under a node, once around a loop", async () => {
  const store = parse(`ex:a a skos:Concept . ex:b a skos:Concept ; skos:broader ex:a .
    ex:c a skos:Concept ; skos:broader ex:b . ex:leaf a skos:Concept ; skos:broader ex:c .
    ex:b skos:broader ex:c .`);
  const [hierarchy] = hierarchiesOf(shape);
  const names = (paths: { value: string }[][]) =>
    paths.map((path) => path.map(({ value }) => value.replace("http://example.org/", "")));
  expect(names(await branchesBelow(store, hierarchy!, "", ex("a")))).toEqual([["b"], ["b", "c"]]);
  expect(await branchesBelow(store, hierarchy!, "", ex("leaf"))).toEqual([]);
});

test("a graph's own triples, in a named graph, nest too, each link once", async () => {
  const store = RdfStore.createDefault();
  const quads = new Parser().parse(
    `${prefixes} ex:a a skos:Concept . ex:b a skos:Concept ; skos:broader ex:a .`,
  );
  for (const graph of [ex("graph"), ex("import")]) {
    for (const { subject, predicate, object } of quads) {
      store.addQuad(factory.quad(subject, predicate, object, graph));
    }
  }
  const [hierarchy] = hierarchiesOf(shape);
  const rows = await levelOf(store, hierarchy!, "en", "");
  expect(rows.map(({ term, hasChildren }) => [term.value, hasChildren])).toEqual([
    ["http://example.org/a", true],
  ]);
  expect((await graphOf(store, hierarchy!, "")).index.links).toHaveLength(1);
});

test("an instance of a class below the target class is a member, at any depth and in any graph", async () => {
  // ex:Tuber is below ex:Food through a class the shapes graph knows, and one only the data does.
  const [flat] = hierarchiesOf(
    parse(`
      ex:FoodShape sh:targetClass ex:Food ; sh:property ex:foodLabel .
      ex:foodLabel sh:path skos:prefLabel ; shui:propertyRole shui:LabelRole .
      ex:Vegetable rdfs:subClassOf ex:Food . ex:Food rdfs:subClassOf ex:Vegetable .`),
  );
  const data = parse(`
    ex:Tuber rdfs:subClassOf ex:Vegetable .
    ex:potato a ex:Tuber ; skos:prefLabel "Potato"@en .
    ex:kale a ex:Vegetable, ex:Food ; skos:prefLabel "Kale"@en .
    ex:pan a ex:Tool ; skos:prefLabel "Pan"@en .`);

  const rows = await levelOf(data, flat!, "en", "");

  expect(rows.map(({ term }) => term.value)).toEqual([ex("kale").value, ex("potato").value]);
});
