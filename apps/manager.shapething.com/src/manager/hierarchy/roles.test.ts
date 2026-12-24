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

test("no hierarchy without a target class", () => {
  expect(
    hierarchiesOf(
      shapes(
        `ex:A sh:property ex:up . ex:up sh:path ex:broader ; shui:propertyRole st:ParentRole .`,
      ),
    ),
  ).toEqual([]);
});

test("a target class with no parent or child role is one flat list", () => {
  const [hierarchy] = hierarchiesOf(
    shapes(`ex:Topic sh:targetClass ex:Topic ; sh:property ex:name .
      ex:name sh:path ex:title ; shui:propertyRole shui:LabelRole .`),
  );
  expect(hierarchy).toMatchObject({
    classes: [{ value: "http://example.org/Topic" }],
    label: "<http://example.org/title>",
  });
  expect(hierarchy?.up).toBeUndefined();
});

test("without a parent or child role, the target-class shapes make one flat list", () => {
  const [hierarchy, ...rest] = hierarchiesOf(
    shapes(`ex:ConceptShape sh:targetClass ex:Concept ; sh:property ex:conceptName .
      ex:conceptName sh:path ex:prefLabel ; shui:propertyRole shui:LabelRole .
      ex:SchemeShape sh:targetClass ex:Scheme .`),
  );
  expect(rest).toEqual([]);
  expect(hierarchy?.up).toBeUndefined();
  expect(hierarchy?.classes.map(({ value }) => value)).toEqual([
    "http://example.org/Concept",
    "http://example.org/Scheme",
  ]);
  expect(hierarchy?.label).toBe("<http://example.org/prefLabel>");
});

test("st:FacetRole marks the property shapes the filters are made of", () => {
  const [hierarchy] = hierarchiesOf(
    shapes(`ex:Topic sh:targetClass ex:Topic ; sh:property ex:up, ex:scheme .
      ex:up sh:path ex:broader ; shui:propertyRole st:ParentRole .
      ex:scheme sh:path ex:inScheme ; shui:propertyRole shui:ClassificationRole, st:FacetRole .`),
  );
  expect(hierarchy?.facets.map(({ value }) => value)).toEqual(["http://example.org/scheme"]);
});

test("a deactivated shape of the same class adds its filters to the hierarchy", () => {
  const hierarchies = hierarchiesOf(
    shapes(`ex:Topic sh:targetClass ex:Topic ; sh:property ex:up, ex:scheme .
      ex:up sh:path ex:broader ; shui:propertyRole st:ParentRole .
      ex:scheme sh:path ex:inScheme ; shui:propertyRole st:FacetRole .
      ex:TopicFilters sh:targetClass ex:Topic ; sh:deactivated true ; sh:property ex:without .
      ex:without sh:path ex:part ; shui:propertyRole st:FacetRole .
      ex:Other sh:targetClass ex:Other ; sh:property ex:otherFilter .
      ex:otherFilter sh:path ex:kind ; shui:propertyRole st:FacetRole .`),
  );
  expect(hierarchies.map(({ facets }) => facets.map(({ value }) => value))).toEqual([
    ["http://example.org/scheme", "http://example.org/without"],
  ]);
});

test("shui:ClassificationRole paths are where a row's classification chips come from", () => {
  const [hierarchy] = hierarchiesOf(
    shapes(`ex:Topic sh:targetClass ex:Topic ; sh:property ex:up, ex:scheme, ex:collection .
      ex:up sh:path ex:broader ; shui:propertyRole st:ParentRole .
      ex:scheme sh:path ex:inScheme ; shui:propertyRole shui:ClassificationRole ; sh:class ex:Scheme .
      ex:collection sh:path [ sh:inversePath ex:member ] ; shui:propertyRole shui:ClassificationRole ;
        sh:class ex:Collection .
      ex:Scheme sh:targetClass ex:Scheme ; sh:property ex:title .
      ex:Collection sh:targetClass ex:Collection ; sh:property ex:title .
      ex:title sh:path [ sh:alternativePath ( ex:name ex:titleText ) ] ;
        shui:propertyRole shui:LabelRole .`),
  );
  expect(hierarchy?.classification).toBe(
    "<http://example.org/inScheme>|^(<http://example.org/member>)",
  );
  // The chip is labelled by the shape targeting its value's class, not the row's own label role.
  expect(hierarchy?.classificationLabel).toBe(
    "(<http://example.org/name>|<http://example.org/titleText>)",
  );
});

test("a classification value is labelled by the sh:node of its property shape", () => {
  const [hierarchy] = hierarchiesOf(
    shapes(`ex:Recipe sh:targetClass ex:Recipe ; sh:property ex:recipeName, ex:cuisine .
      ex:recipeName sh:path ex:name ; shui:propertyRole shui:LabelRole .
      ex:cuisine sh:path ex:inCuisine ; shui:propertyRole shui:ClassificationRole ;
        sh:class ex:Cuisine ; sh:node ex:CuisineName .
      ex:CuisineName sh:property [ sh:path ex:prefLabel ; shui:propertyRole shui:LabelRole ] .`),
  );
  expect(hierarchy?.label).toBe("<http://example.org/name>");
  expect(hierarchy?.classificationLabel).toBe("<http://example.org/prefLabel>");
});

test("the class a parent is of counts when only some members are of it", () => {
  const [hierarchy] = hierarchiesOf(
    shapes(`ex:Item sh:targetClass ex:Folder, ex:Query ; sh:property ex:up .
      ex:up sh:path ex:partOf ; sh:class ex:Folder ; shui:propertyRole st:ParentRole .`),
  );
  expect(hierarchy?.parentClasses).toMatchObject([{ value: "http://example.org/Folder" }]);
  const [same] = hierarchiesOf(
    shapes(`ex:Topic sh:targetClass ex:Topic ; sh:property ex:up .
      ex:up sh:path ex:broader ; sh:class ex:Topic ; shui:propertyRole st:ParentRole .`),
  );
  expect(same?.parentClasses).toBeUndefined();
});
