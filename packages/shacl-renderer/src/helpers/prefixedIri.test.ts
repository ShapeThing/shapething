import { expect, test } from "vite-plus/test";
import { expandPrefixed, prefixedIri } from "@/helpers/prefixedIri.tsx";
import { factory } from "@/helpers/factory.ts";

test("prefixedIri - shrinks a known-namespace IRI to prefix:localName", () => {
  expect(prefixedIri(factory.namedNode("http://purl.org/dc/elements/1.1/title"))).toEqual(
    "dc:title",
  );
  expect(prefixedIri(factory.namedNode("http://www.w3.org/2000/01/rdf-schema#label"))).toEqual(
    "rdfs:label",
  );
});

test("prefixedIri - undefined for an IRI with no known prefix", () => {
  expect(prefixedIri(factory.namedNode("http://totally-unknown.example/thing"))).toBeUndefined();
});

test("prefixedIri - undefined for a bare namespace IRI with nothing left over for a local name", () => {
  expect(prefixedIri(factory.namedNode("http://purl.org/dc/elements/1.1/"))).toBeUndefined();
});

test("prefixedIri - prefers the most specific (longest) matching namespace", () => {
  expect(prefixedIri(factory.namedNode("http://purl.org/dc/terms/title"))).toEqual("dcterms:title");
});

test("prefixedIri - a sourcePrefixes alias for a brand new namespace is used", () => {
  expect(
    prefixedIri(factory.namedNode("http://example.com/vocab#Widget"), {
      myvocab: "http://example.com/vocab#",
    }),
  ).toEqual("myvocab:Widget");
});

test("prefixedIri - a sourcePrefixes alias for an already-known namespace wins over the built-in one", () => {
  expect(
    prefixedIri(factory.namedNode("http://schema.org/name"), {
      schema1: "http://schema.org/",
    }),
  ).toEqual("schema1:name");
});

test("prefixedIri - a sourcePrefixes entry reusing a built-in alias for a different namespace doesn't clobber it", () => {
  const sourcePrefixes = { ex: "http://mycompany.example/" };
  expect(prefixedIri(factory.namedNode("http://mycompany.example/thing"), sourcePrefixes)).toEqual(
    "ex:thing",
  );
  expect(prefixedIri(factory.namedNode("http://example.org/thing"), sourcePrefixes)).toEqual(
    "ex:thing",
  );
});

test("expandPrefixed - a typed prefixed name becomes its full IRI, the embedder's prefix first", () => {
  const sourcePrefixes = { abc: "https://example.org/abc/model#", "": "https://example.org/own#" };
  expect(expandPrefixed("abc:Person", sourcePrefixes)).toEqual(
    "https://example.org/abc/model#Person",
  );
  expect(expandPrefixed(":Thing", sourcePrefixes)).toEqual("https://example.org/own#Thing");
  expect(expandPrefixed("skos:broader")).toEqual("http://www.w3.org/2004/02/skos/core#broader");
});

test("expandPrefixed - leaves full IRIs, unknown prefixes and plain text alone", () => {
  expect(expandPrefixed("https://example.org/x")).toEqual("https://example.org/x");
  expect(expandPrefixed("nope:Thing")).toEqual("nope:Thing");
  expect(expandPrefixed("Thing")).toEqual("Thing");
});
