import { compileFilter } from "@shapething/shacl-renderer";
import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { factory } from "../data-model/rdf.ts";
import {
  filterFromParams,
  filterParams,
  searchWithFilter,
  selectionCount,
} from "./filterParams.ts";

const prefixes = { ex: "http://example.org/" };
const parse = (turtle: string) => {
  const store = RdfStore.createDefault();
  const declared = `@prefix sh: <http://www.w3.org/ns/shacl#> . @prefix ex: <http://example.org/> .
    @prefix st: <http://shapething.com/> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .`;
  for (const quad of new Parser().parse(declared + turtle)) store.addQuad(quad);
  return store;
};
const facetShape = {
  nodeShape: factory.namedNode("http://example.org/Facets"),
  shapesGraph: parse(`
    ex:Facets sh:property
      [ sh:path ex:season ], [ sh:path ex:energy ], [ sh:path ex:kind ], [ sh:path ex:file ],
      [ sh:path [ sh:alternativePath ( ex:name ex:description ) ] ], ex:Dish-without .
    ex:Dish-without sh:path ( ex:line ex:ingredient ) .`),
};

const filter = (search: string) =>
  filterFromParams(new URLSearchParams(search), facetShape, prefixes);
const compiled = (store: RdfStore) => {
  const rootNode = store.getQuads(
    null,
    null,
    factory.namedNode("http://www.w3.org/ns/shacl#NodeShape"),
  )[0].subject as ReturnType<typeof factory.namedNode>;
  return compileFilter({ store, rootNode }, { classGraphs: [facetShape.shapesGraph] });
};

// As facet mode writes them: value constraints in a qualified value shape, others on the property.
const constraints = [
  `sh:path ex:season ; sh:qualifiedMinCount 1 ;
    sh:qualifiedValueShape [ sh:in ( ex:summer <http://other.example/a?b=c&d> "Fresh"@en ) ]`,
  `sh:path ex:energy ; sh:qualifiedMinCount 1 ;
    sh:qualifiedValueShape [ sh:minInclusive 100 ; sh:maxInclusive 2.5 ]`,
  `sh:path ex:kind ; st:classIn ( ex:Vegetable ) ; sh:sparql [ sh:select "derived" ]`,
  `sh:path [ sh:alternativePath ( ex:name ex:description ) ] ; sh:qualifiedMinCount 1 ;
    sh:qualifiedValueShape [ sh:pattern "a+ & b^^c" ; sh:flags "i" ]`,
  `sh:path ( ex:line ex:ingredient ) ; sh:not [ sh:in ( ex:nut ) ]`,
];
const written = (...each: string[]) =>
  parse(`ex:filter a sh:NodeShape ; sh:property ${each.map((one) => `[ ${one} ]`).join(", ")} .`);

test("a filter reads as one parameter per value, named after its facet", () => {
  expect(filterParams(written(...constraints), facetShape, prefixes).sort()).toEqual(
    [
      ["season", "ex:summer"],
      ["season", "<http://other.example/a?b=c&d>"],
      ["season", "Fresh^^@en"],
      ["energy.minInclusive", "100^^xsd:integer"],
      ["energy.maxInclusive", "2.5^^xsd:decimal"],
      ["kind.classIn", "ex:Vegetable"],
      ["search.pattern", "a+ & b^^c"],
      ["search.flags", "i"],
      ["Dish-without.not", "ex:nut"],
    ].sort(),
  );
});

test.each(constraints)("a filter survives the URL: %s", (constraint) => {
  const params = filterParams(written(constraint), facetShape, prefixes);
  const restored = filter(searchWithFilter("?dataset=example", params, facetShape))!;
  expect(filterParams(restored, facetShape, prefixes)).toEqual(params);
  expect(compiled(restored)).not.toBe("");
  expect(compiled(restored)).toBe(compiled(written(constraint)));
});

test("each value picked is a selection, a range or a text search one together", () => {
  // Three seasons, the energy from and to, a kind, the text with its flags, and an ingredient left out.
  expect(selectionCount(filterParams(written(...constraints), facetShape, prefixes))).toBe(7);
  expect(selectionCount([])).toBe(0);
});

test("an empty list still lets nothing through", () => {
  const params = filterParams(
    parse(`ex:filter a sh:NodeShape ; sh:property
      [ sh:path ex:season ; sh:qualifiedValueShape [ sh:in () ] ] .`),
    facetShape,
    prefixes,
  );
  expect(params).toEqual([["season", "rdf:nil"]]);
  expect(compiled(filter("?season=rdf:nil")!)).not.toBe("");
});

test("only the filters of the query are replaced", () => {
  const before =
    "?dataset=example&file=a.ttl&other=1&season=ex:summer&energy.minInclusive=1^^xsd:integer";
  expect(searchWithFilter(before, [["season", "ex:winter"]], facetShape)).toBe(
    "?dataset=example&file=a.ttl&other=1&season=ex:winter",
  );
  expect(searchWithFilter("?season=ex:summer", [], facetShape)).toBe("");
});

test("a facet never takes the host's own parameters", () => {
  expect(filter("?dataset=example&file=a.ttl")).toBeUndefined();
  expect(filterParams(filter("?file-2=ex:a")!, facetShape, prefixes)).toEqual([["file-2", "ex:a"]]);
});

test("nothing chosen, or nothing readable, is no filter", () => {
  expect(filterParams(parse("ex:filter a sh:NodeShape ."), facetShape, prefixes)).toEqual([]);
  expect(filter("")).toBeUndefined();
  expect(filter("?season=nonsense&unknown=ex:a&kind.classIn=nope:a")).toBeUndefined();
});
