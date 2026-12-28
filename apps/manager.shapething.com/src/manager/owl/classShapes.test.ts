import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory } from "../data-model/rdf.ts";
import { classShapes, formShapes } from "./classShapes.ts";

test("a deactivated shape targets the class, but is not in its form", () => {
  const store = RdfStore.createDefault();
  const turtle = `@prefix sh: <http://www.w3.org/ns/shacl#> . @prefix ex: <http://example.org/> .
    ex:TopicShape sh:targetClass ex:Topic .
    ex:TopicFilters sh:targetClass ex:Topic ; sh:deactivated true .`;
  for (const quad of new Parser().parse(turtle)) store.addQuad(quad);
  const topic = factory.namedNode("http://example.org/Topic");
  const dataModel = {
    store,
    dataModelIRI: factory.namedNode("http://example.org/model"),
  } as DataModel;

  expect(classShapes(store, topic)).toHaveLength(2);
  expect(formShapes(dataModel, topic).map(({ value }) => value)).toEqual([
    "http://example.org/TopicShape",
  ]);
});
