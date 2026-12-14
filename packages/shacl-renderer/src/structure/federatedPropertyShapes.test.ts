import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";
import { Engine as ShaclEngine } from "shacl-engine";
import { factory } from "@/helpers/factory.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { ex, queryPrefixes, sh } from "@/helpers/namespaces.ts";
import { shapesGraphWithoutDynamicIn } from "./shapesGraphWithoutDynamicIn.ts";
import {
  federatedPropertyShapes,
  withoutUncheckableRemoteValueResults,
} from "./federatedPropertyShapes.ts";

const parse = (turtle: string) => parseRdf(`${queryPrefixes}\n\n${turtle}`, "text/turtle");

// Mirrors the federated AutoCompleteEditor story / academic showcase: a remote value (only
// described on DBpedia) used to always show "Error:" for sh:class and "Value does not have shape"
// for sh:node, since neither can ever pass against the local dataGraph.
const shapesTurtle = `
  ex:PersonShape a sh:NodeShape ;
    sh:targetClass ex:Person ;
    sh:property ex:federatedProperty, ex:localProperty .

  ex:federatedProperty sh:path ex:favouritePhilosopher ;
    sh:class ex:Philosopher ;
    sh:node ex:PhilosopherShape ;
    sh:in [ sh:select """
      SELECT ?value WHERE { SERVICE <https://example.com/sparql> { ?value a ex:Philosopher } }
    """ ] .

  ex:localProperty sh:path ex:knows ;
    sh:class ex:Philosopher .

  ex:PhilosopherShape sh:property [ sh:path rdfs:label ; sh:minCount 1 ] .
`;

const validate = async (dataTurtle: string) => {
  const shapesGraph = await parse(shapesTurtle);
  const dataGraph = await parse(dataTurtle);
  const engine = new ShaclEngine(shapesGraphWithoutDynamicIn(shapesGraph).asDataset(), { factory });
  const report = await engine.validate({ dataset: dataGraph.asDataset(), terms: [ex("alice")] }, [
    { terms: [ex("PersonShape")] },
  ]);
  return withoutUncheckableRemoteValueResults(
    report.results,
    federatedPropertyShapes(shapesGraph),
    dataGraph,
  );
};

test("federatedPropertyShapes() finds shapes whose sh:in/shui:searchQuery reach a SERVICE", async () => {
  const shapesGraph = await parse(`
    ${shapesTurtle}
    ex:searchProperty shui:searchQuery "SELECT ?value WHERE { SERVICE <https://example.com/sparql> { ?value ?p ?o } }" .
    ex:localSelectProperty sh:in [ sh:select "SELECT ?value WHERE { ?value a ex:Local }" ] .
  `);

  expect([...federatedPropertyShapes(shapesGraph)].sort()).toEqual(
    [ex("federatedProperty").value, ex("searchProperty").value].sort(),
  );
});

test("withoutUncheckableRemoteValueResults() drops sh:class/sh:node results for a remote value of a federated property", async () => {
  const results = await validate(`
    ex:alice a ex:Person ;
      ex:favouritePhilosopher <http://dbpedia.org/resource/Aristotle> .
  `);

  expect(results).toEqual([]);
});

test("withoutUncheckableRemoteValueResults() keeps those results for local values and non-federated properties", async () => {
  const results = await validate(`
    ex:alice a ex:Person ;
      ex:favouritePhilosopher ex:localPhilosopher ;
      ex:knows <http://dbpedia.org/resource/Plato> .
    ex:localPhilosopher a ex:NotAPhilosopher .
  `);

  const summary = results.map((result) => [
    result.shape.ptr.term.value,
    result.constraintComponent?.value,
  ]);
  expect(summary).toContainEqual([
    ex("federatedProperty").value,
    sh("ClassConstraintComponent").value,
  ]);
  expect(summary).toContainEqual([
    ex("federatedProperty").value,
    sh("NodeConstraintComponent").value,
  ]);
  expect(summary).toContainEqual([ex("localProperty").value, sh("ClassConstraintComponent").value]);
});

test("federatedPropertyShapes() includes a property shape sharing a federated shape's path under the same parent", async () => {
  const shapesGraph = await parse(`
    ex:ConceptShape sh:property ex:profileMatch, ex:federatedMatch, ex:otherProperty .
    ex:OtherShape sh:property ex:unrelatedMatch .

    ex:profileMatch sh:path ex:match ; sh:class ex:Concept .
    ex:federatedMatch sh:path ex:match ;
      shui:searchQuery "SELECT ?value WHERE { SERVICE <https://example.com/sparql> { ?value ?p ?o } }" .
    ex:otherProperty sh:path ex:other ; sh:class ex:Concept .
    ex:unrelatedMatch sh:path ex:match ; sh:class ex:Concept .
  `);

  expect([...federatedPropertyShapes(shapesGraph)].sort()).toEqual(
    [ex("federatedMatch").value, ex("profileMatch").value].sort(),
  );
});

// The NL SBB story (Application profiles/NL SBB - Concept): skos-ap-nl.ttl's own match/iso-thes
// shapes carry sh:class skos:Concept, while skos-ap-nl-tooi-federation.ttl adds a separate co-path
// shape with the TOOI shui:searchQuery. The TOOI values in the demo data must not be reported as
// "Must be a skos:Concept" - only the demo data's real sh:disjoint conflict remains.
test("withoutUncheckableRemoteValueResults() leaves only checkable results for the NL SBB federated story", async () => {
  const dir = new URL("../stories/showcases/application-profiles/", import.meta.url);
  const base = "http://example.com/skos-ap-nl.ttl";
  const read = (file: string) => readFileSync(new URL(file, dir), "utf8");
  const withBase = (turtle: string) => parseRdf(`@base <${base}> .\n${turtle}`, "text/turtle");
  const shapesGraph = await withBase(
    ["skos-ap-nl.ttl", "skos-ap-nl-tooi-federation.ttl", "skos-ap-nl-configuration.ttl"]
      .map(read)
      .join("\n"),
  );
  const dataGraph = await withBase(read("skos-ap-nl.ttl"));
  const engine = new ShaclEngine(shapesGraphWithoutDynamicIn(shapesGraph).asDataset(), { factory });
  const report = await engine.validate(
    { dataset: dataGraph.asDataset(), terms: [factory.namedNode(`${base}#data`)] },
    [{ terms: [factory.namedNode("http://nlbegrip.nl/def/skosapnl#Concept")] }],
  );

  const results = withoutUncheckableRemoteValueResults(
    report.results,
    federatedPropertyShapes(shapesGraph),
    dataGraph,
  );

  expect(
    results.map((result) => [
      result.shape.ptr.term.value.split("#")[1],
      result.constraintComponent?.value.split("#")[1],
    ]),
  ).toEqual(
    expect.arrayContaining([
      ["Concept-closeMatch", "DisjointConstraintComponent"],
      ["Concept-relatedMatch", "DisjointConstraintComponent"],
    ]),
  );
  expect(results).toHaveLength(2);
});
