import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { hierarchiesOf } from "./roles.ts";

const shapes = (turtle: string) => {
  const store = RdfStore.createDefault();
  const prefixes = `@prefix sh: <http://www.w3.org/ns/shacl#> . @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
    @prefix st: <http://shapething.com/> . @prefix ex: <http://example.org/> .`;
  for (const quad of new Parser().parse(prefixes + turtle)) store.addQuad(quad);
  return store;
};

test("parent and child roles make one path up, the child paths read backwards", () => {
  const [hierarchy] = hierarchiesOf(
    shapes(`ex:Topic sh:targetClass ex:Topic ; sh:property ex:up, ex:down, ex:top, ex:name .
      ex:up sh:path [ sh:alternativePath ( ex:broader ex:partOf ) ] ; shui:propertyRole st:ParentRole .
      ex:down sh:path ex:narrower ; shui:propertyRole st:ChildRole .
      ex:top sh:path [ sh:inversePath ex:hasTop ] ; shui:propertyRole st:RootRole .
      ex:name sh:path ex:title ; shui:propertyRole shui:LabelRole .`),
  );
  expect(hierarchy).toMatchObject({
    classes: [{ value: "http://example.org/Topic" }],
    up: "(<http://example.org/broader>|<http://example.org/partOf>)|^(<http://example.org/narrower>)",
    root: "^(<http://example.org/hasTop>)",
    label: "<http://example.org/title>",
  });
});

test("no hierarchy without a target class or a parent or child role", () => {
  expect(
    hierarchiesOf(
      shapes(`ex:A sh:property ex:up . ex:up sh:path ex:broader ; shui:propertyRole st:ParentRole .
        ex:B sh:targetClass ex:B ; sh:property ex:name .
        ex:name sh:path ex:title ; shui:propertyRole shui:LabelRole .`),
    ),
  ).toEqual([]);
});

test("st:FacetRole marks the property shapes the filters are made of", () => {
  const [hierarchy] = hierarchiesOf(
    shapes(`ex:Topic sh:targetClass ex:Topic ; sh:property ex:up, ex:scheme .
      ex:up sh:path ex:broader ; shui:propertyRole st:ParentRole .
      ex:scheme sh:path ex:inScheme ; shui:propertyRole shui:ClassificationRole, st:FacetRole .`),
  );
  expect(hierarchy?.facets.map(({ value }) => value)).toEqual(["http://example.org/scheme"]);
});
