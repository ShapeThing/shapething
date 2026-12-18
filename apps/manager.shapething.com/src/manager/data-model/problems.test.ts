import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import type { DataModel } from "./loadDataModel.ts";
import { factory } from "./rdf.ts";
import { findProblems } from "./problems.ts";

const main = factory.namedNode("http://example.org/model#");
const imported = factory.namedNode("http://example.org/imported");

function dataModel(own: string, other = ""): DataModel {
  const store = RdfStore.createDefault();
  const prefixes = `
    @prefix ex: <http://example.org/> .
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    @prefix owl: <http://www.w3.org/2002/07/owl#> .
    @prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
  `;
  for (const [turtle, graph] of [
    [own, main],
    [other, imported],
  ] as const) {
    for (const quad of new Parser().parse(prefixes + turtle)) {
      store.addQuad(factory.quad(quad.subject, quad.predicate, quad.object, graph));
    }
  }
  return { dataModelIRI: main, store, importedGraphIRIs: [imported] } as unknown as DataModel;
}

// Compact: node -> its problems, as "message term".
const outline = (model: DataModel) =>
  Object.fromEntries(
    [...findProblems(model)].map(([key, list]) => [
      key.replace("NamedNode http://example.org/", ""),
      list.map(({ message, term }) =>
        [message, term?.value.replace("http://example.org/", "")].filter(Boolean).join(" "),
      ),
    ]),
  );

test("references to what is not there, on the node with a page", () => {
  const model = dataModel(
    `
    <http://example.org/model#> a sh:ShapesGraph .
    ex:PersonShape a sh:NodeShape ; sh:targetClass ex:Person ;
      sh:property ex:knows .
    ex:knows sh:path ex:knows ; sh:node ex:Missing ; sh:group ex:NoGroup ;
      sh:or ( [ sh:node ex:AlsoMissing ] [ sh:node ex:AgentShape ] ) .
    `,
    `ex:AgentShape a sh:NodeShape ; sh:targetClass ex:Agent .`,
  );
  expect(outline(model)).toEqual({
    knows: [
      "problem-node-undefined Missing",
      "problem-node-undefined AlsoMissing",
      "problem-group-undefined NoGroup",
    ],
  });
});

test("undeclared classes and properties, only for an ontology", () => {
  const model = dataModel(`
    <http://example.org/model#> a owl:Ontology, sh:ShapesGraph .
    ex:Person a owl:Class .
    ex:PersonShape a sh:NodeShape ; sh:targetClass ex:Persoon ; sh:property ex:name .
    ex:name sh:path ex:naam ; sh:class ex:Person .
  `);
  expect(outline(model)).toEqual({
    PersonShape: ["problem-class-undeclared Persoon"],
    name: ["problem-path-undeclared naam"],
  });
});

test("a path that is another class's property, only for an ontology", () => {
  const model = dataModel(
    `
    <http://example.org/model#> a owl:Ontology, sh:ShapesGraph .
    ex:PersonShape a sh:NodeShape ; sh:targetClass ex:Employee ;
      sh:property ex:nameShape, ex:salaryShape, ex:wheelsShape, ex:noteShape .
    ex:nameShape sh:path ex:name .
    ex:salaryShape sh:path ex:salary .
    ex:wheelsShape sh:path ex:wheels .
    ex:noteShape sh:path ex:note .
    `,
    `
    @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
    ex:Person a owl:Class . ex:Car a owl:Class .
    ex:Employee a owl:Class ; rdfs:subClassOf ex:Person .
    ex:name rdfs:domain ex:Person .
    ex:salary rdfs:subPropertyOf ex:name .
    ex:wheels rdfs:domain [ owl:unionOf ( ex:Car ex:Bike ) ] .
    ex:note a rdf:Property .
    `,
  );
  expect(outline(model)).toEqual({ wheelsShape: ["problem-path-not-of-class Employee"] });
});

test("groups and shapes nothing uses", () => {
  const model = dataModel(`
    ex:Empty a sh:PropertyGroup .
    ex:Used a sh:PropertyGroup .
    ex:Lonely a sh:NodeShape .
    ex:Referred a sh:NodeShape .
    ex:Targeting a sh:NodeShape ; sh:targetNode ex:x ; sh:property [ sh:group ex:Used ; sh:node ex:Referred ] .
  `);
  expect(outline(model)).toEqual({
    Empty: ["problem-group-unused"],
    Lonely: ["problem-shape-unused"],
  });
});
