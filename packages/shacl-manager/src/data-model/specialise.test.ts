import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { isDeactivated } from "./editGraphs.ts";
import type { DataModel } from "./loadDataModel.ts";
import { factory } from "./rdf.ts";
import { specialiseShape } from "./specialise.ts";
import { toTurtle } from "./turtle.ts";

const main = factory.namedNode("http://example.org/model#");
const imported = factory.namedNode("http://standard.example/shapes");
const std = (local: string) => factory.namedNode(`http://standard.example/${local}`);
const sh = (local: string) => factory.namedNode(`http://www.w3.org/ns/shacl#${local}`);

function dataModel(): DataModel {
  const store = RdfStore.createDefault();
  const quads = new Parser().parse(`
    @prefix std: <http://standard.example/> .
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    @prefix owl: <http://www.w3.org/2002/07/owl#> .
    std:Person a owl:Class, sh:NodeShape ;
      sh:property [ sh:path std:name ; sh:in ( "a" "b" ) ] , std:emailShape .
    std:emailShape sh:path std:email ; sh:maxCount 1 .
    std:Other sh:node std:Person .
  `);
  for (const quad of quads) {
    store.addQuad(factory.quad(quad.subject, quad.predicate, quad.object, imported));
  }
  // The data model already has something by the name the copy would get.
  store.addQuad(
    factory.quad(
      factory.namedNode("http://example.org/model#Person"),
      sh("name"),
      factory.literal("taken"),
      main,
    ),
  );
  return {
    dataModelIRI: main,
    store,
    prefixes: { std: "http://standard.example/", sh: "http://www.w3.org/ns/shacl#" },
    ownPrefixes: {},
    importedGraphIRIs: [imported],
    cachedGraphIRIs: [],
    unresolvableGraphIRIs: [],
  } as unknown as DataModel;
}

test("an editable copy in the own graph, the original switched off", async () => {
  const model = dataModel();
  const { dataModel: next, copy } = specialiseShape(model, std("Person"));
  expect(copy.value).toBe("http://example.org/model#Person-2");
  expect(isDeactivated(next, std("Person"))).toBe(true);

  const own = next.store.getQuads(null, null, null, main);
  const ownOf = (subject: ReturnType<typeof factory.namedNode>) =>
    own.filter((quad) => quad.subject.equals(subject));
  // A shape only, targeting the class the original was.
  expect(ownOf(copy).some((quad) => quad.object.value.endsWith("owl#Class"))).toBe(false);
  expect(ownOf(copy).some((quad) => quad.predicate.equals(sh("targetClass")))).toBe(true);
  // The named property shape copied under a new IRI, the blank one with its list.
  const emailCopy = factory.namedNode("http://example.org/model#emailShape");
  expect(ownOf(emailCopy)).toHaveLength(2);
  const turtle = toTurtle(own, {});
  expect(turtle).toContain("<http://standard.example/name>");
  expect(turtle).toMatch(/\(\s*"a"\s+"b"\s*\)/);
  // The import is left as it is.
  expect(next.store.countQuads(std("Other"), sh("node"), std("Person"), imported)).toBe(1);
});
