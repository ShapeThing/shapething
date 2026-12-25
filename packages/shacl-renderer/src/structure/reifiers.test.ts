import { expect, test } from "vite-plus/test";
import { Parser } from "n3";
import type { Quad, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { diffQuads } from "@/helpers/diffQuads.ts";
import { factory } from "@/helpers/factory.ts";
import { ex, rdf } from "@/helpers/namespaces.ts";
import { makeReactive } from "@/helpers/reactiveRdfStore.ts";
import { renameInStore } from "@/helpers/renameTerm.ts";
import { createStagingGraph } from "@/helpers/stagingGraph.ts";
import { termKey } from "@/helpers/termKey.ts";
import { removePropertyPath } from "@/structure/paths/removePropertyPath.ts";
import { replacePropertyPath } from "@/structure/paths/replacePropertyPath.ts";
import { reifiersOf } from "@/structure/reifiers.ts";

const parse = (turtle: string) => {
  const store = RdfStore.createDefault();
  const quads: Quad[] = new Parser({ factory }).parse(
    `@prefix ex: <http://example.org/> . ${turtle}`,
  );
  for (const quad of quads) store.addQuad(quad);
  return store;
};
const said = (value: Term, subject = ex("bob")) =>
  factory.quad(subject, ex("said"), value as ReturnType<typeof ex>);
const said_ = { type: "predicate", predicate: ex("said") } as const;

test("termKey - triple terms are told apart by their terms", () => {
  expect(termKey(said(ex("a")))).not.toEqual(termKey(said(ex("b"))));
  expect(termKey(said(ex("a")))).toEqual(termKey(said(ex("a"))));
});

test("replacing a value keeps its reifiers", () => {
  const store = parse(`ex:bob ex:said "a" {| ex:source ex:s |}, "b" {| ex:source ex:t |} .`);
  const [reifier] = reifiersOf(said(factory.literal("a")), store);
  replacePropertyPath(said_, ex("bob"), store, factory.literal("a"), factory.literal("c"));
  expect(reifiersOf(said(factory.literal("a")), store)).toEqual([]);
  expect(reifiersOf(said(factory.literal("c")), store)[0].equals(reifier)).toBe(true);
  expect(reifiersOf(said(factory.literal("b")), store)).toHaveLength(1);
});

test("removing a value removes its reifiers with what they say", () => {
  const store = parse(`ex:bob ex:said "a" {| ex:source [ ex:title "x" ] |} .`);
  removePropertyPath(said_, ex("bob"), store, factory.literal("a"));
  expect(store.size).toBe(0);
});

test("a reifier that is still in use keeps what it says", () => {
  const store = parse(`ex:bob ex:said "a" ~ ex:r, "b" ~ ex:r . ex:r ex:source ex:s .`);
  removePropertyPath(said_, ex("bob"), store, factory.literal("a"));
  expect(store.getQuads(ex("r"), ex("source"))).toHaveLength(1);
  expect(store.getQuads(ex("r"), rdf("reifies"))).toHaveLength(1);
});

test("renaming a resource renames it inside triple terms", () => {
  const store = parse(`ex:bob ex:said "a" {| ex:source ex:s |} .`);
  renameInStore(store, ex("bob"), ex("rob"));
  expect(reifiersOf(said(factory.literal("a"), ex("rob")), store)).toHaveLength(1);
  expect(store.size).toBe(3);
});

test("a diff and a staging graph keep several reifiers apart", () => {
  const before = parse(`ex:bob ex:said "a", "b" .`);
  const r = factory.blankNode("r");
  const add = (store: RdfStore) => {
    store.addQuad(factory.quad(r, rdf("reifies"), said(factory.literal("a"))));
    store.addQuad(factory.quad(r, rdf("reifies"), said(factory.literal("b"))));
  };
  const target = makeReactive(before);
  const staging = createStagingGraph(target);
  add(staging.dataGraph);
  expect(staging.changes().additions).toHaveLength(2);
  const original = target.getQuads();
  staging.commit();
  expect(diffQuads(original, target.getQuads()).additions).toHaveLength(2);
});
