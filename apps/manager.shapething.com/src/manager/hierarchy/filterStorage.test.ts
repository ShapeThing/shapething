import type { Quad_Object, Quad_Predicate, Quad_Subject, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { factory, termKey } from "../data-model/rdf.ts";
import { parseFilterShape, serializeFilterShape } from "./filterStorage.ts";

const rdf = (name: string) =>
  factory.namedNode(`http://www.w3.org/1999/02/22-rdf-syntax-ns#${name}`);
const sh = (name: string) => factory.namedNode(`http://www.w3.org/ns/shacl#${name}`);
const xsd = (name: string) => factory.namedNode(`http://www.w3.org/2001/XMLSchema#${name}`);
const ex = (name: string) => factory.namedNode(`http://example.org/${name}`);

// A filter shape shaped as facet mode writes one: a root NodeShape, an sh:property whose value
// constraint sits in an sh:qualifiedValueShape (an sh:in list), and a text search's sh:pattern - a
// blank node list, a named node, an integer literal and a language literal between them.
function filterShape() {
  const store = RdfStore.createDefault();
  const add = (subject: Quad_Subject, predicate: Quad_Predicate, object: Quad_Object) =>
    store.addQuad(factory.quad(subject, predicate, object));
  const root = ex("filter");
  add(root, rdf("type"), sh("NodeShape"));

  const property = factory.blankNode("property");
  add(root, sh("property"), property);
  add(property, sh("path"), ex("category"));
  add(property, sh("qualifiedMinCount"), factory.literal("1", xsd("integer")));
  const qualified = factory.blankNode("qualified");
  add(property, sh("qualifiedValueShape"), qualified);
  const list = factory.blankNode("list");
  add(qualified, sh("in"), list);
  add(list, rdf("first"), ex("Books"));
  add(list, rdf("rest"), rdf("nil"));
  add(qualified, sh("pattern"), factory.literal("novel", "en"));
  return store;
}

// Every detail of a term - its type, value, and, for a literal, its language and datatype - so a
// round trip that loses one of those is not mistaken for a match.
const termString = (term: Term) =>
  term.termType === "Literal"
    ? `${termKey(term)} ${term.language} ${term.datatype.value}`
    : termKey(term);

const keys = (store: RdfStore) =>
  store
    .getQuads()
    .map((quad) =>
      [quad.subject, quad.predicate, quad.object, quad.graph].map(termString).join(" "),
    )
    .sort();

test("a filter shape survives the storage round trip intact", () => {
  const restore = parseFilterShape(serializeFilterShape(filterShape()));
  expect(restore).toBeDefined();
  expect(keys(restore!)).toEqual(keys(filterShape()));
  // The language literal keeps its language, and the integer its datatype, not just their value.
  expect(restore!.getQuads(null, sh("pattern"), null, null)[0]?.object).toEqual(
    factory.literal("novel", "en"),
  );
  expect(restore!.getQuads(null, sh("qualifiedMinCount"), null, null)[0]?.object).toEqual(
    factory.literal("1", xsd("integer")),
  );
});

test("nothing chosen is no filter", () => {
  expect(parseFilterShape(serializeFilterShape(undefined))).toBeUndefined();
  expect(parseFilterShape(null)).toBeUndefined();
  expect(parseFilterShape("")).toBeUndefined();
  expect(parseFilterShape("[]")).toBeUndefined();
});

// An untouched facet form still submits its own root triple: a shape with no sh:property narrows
// nothing, so it is stored as no filter rather than seeding the facets with an empty shape.
test("a root NodeShape with no constraints is no filter", () => {
  const bare = RdfStore.createDefault();
  bare.addQuad(factory.quad(ex("filter"), rdf("type"), sh("NodeShape")));
  expect(serializeFilterShape(bare)).toBe("[]");
  expect(parseFilterShape(serializeFilterShape(bare))).toBeUndefined();
});

test("what can't be read is no filter, not a crash", () => {
  expect(parseFilterShape("not json")).toBeUndefined();
  expect(parseFilterShape('{"quads":[]}')).toBeUndefined();
});
