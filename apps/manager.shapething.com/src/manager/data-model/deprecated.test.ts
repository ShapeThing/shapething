import { DataFactory } from "rdf-data-factory";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { hasDeprecated, isDeprecated } from "./deprecated.ts";

const factory = new DataFactory();
const iri = (name: string) => factory.namedNode(`http://example.org/${name}`);
const boolean = factory.namedNode("http://www.w3.org/2001/XMLSchema#boolean");

const store = RdfStore.createDefault();
store.addQuad(
  factory.quad(
    iri("owl"),
    factory.namedNode("http://www.w3.org/2002/07/owl#deprecated"),
    factory.literal("true", boolean),
  ),
);
store.addQuad(
  factory.quad(
    iri("unDeprecated"),
    factory.namedNode("http://www.w3.org/2002/07/owl#deprecated"),
    factory.literal("false", boolean),
  ),
);
const status = factory.namedNode("http://metadataregistry.org/uri/profile/regap/status");
store.addQuad(
  factory.quad(
    iri("registry"),
    status,
    factory.namedNode("http://metadataregistry.org/uri/RegStatus/1008"),
  ),
);
store.addQuad(
  factory.quad(
    iri("published"),
    status,
    factory.namedNode("http://metadataregistry.org/uri/RegStatus/1001"),
  ),
);

test("owl:deprecated true and the registry status Deprecated make a term deprecated", () => {
  expect(isDeprecated({ store }, iri("owl"))).toBe(true);
  expect(isDeprecated({ store }, iri("registry"))).toBe(true);
  expect(isDeprecated({ store }, iri("unDeprecated"))).toBe(false);
  expect(isDeprecated({ store }, iri("published"))).toBe(false);
  expect(isDeprecated({ store }, iri("plain"))).toBe(false);
});

test("hasDeprecated looks below the roots", () => {
  const leaf = { term: iri("registry"), children: [] };
  expect(hasDeprecated({ store }, [{ term: iri("plain"), children: [leaf] }])).toBe(true);
  expect(hasDeprecated({ store }, [{ term: iri("plain"), children: [] }])).toBe(false);
});
