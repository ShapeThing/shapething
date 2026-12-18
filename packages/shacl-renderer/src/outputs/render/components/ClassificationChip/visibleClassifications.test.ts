import { expect, test } from "vite-plus/test";
import { factory } from "@/helpers/factory.ts";
import { visibleClassifications } from "./visibleClassifications.ts";

const classification = (iri: string) => ({ term: factory.namedNode(iri), label: iri });

test("visibleClassifications drops the hidden terms and keeps the rest", () => {
  const scheme = classification("http://example.org/scheme");
  const collection = classification("http://example.org/collection");

  expect(visibleClassifications([scheme, collection], [scheme.term])).toEqual([collection]);
});

test("visibleClassifications keeps every classification when nothing is hidden", () => {
  const a = classification("http://example.org/a");
  const b = classification("http://example.org/b");

  expect(visibleClassifications([a, b])).toEqual([a, b]);
  expect(visibleClassifications([a, b], [classification("http://example.org/c").term])).toEqual([
    a,
    b,
  ]);
});
