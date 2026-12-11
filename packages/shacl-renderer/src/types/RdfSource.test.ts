import { expect, test } from "vite-plus/test";
import { sparqlEndpoint, sparqlEndpointUrl } from "@/types/RdfSource.ts";

test("sparqlEndpoint makes a URL whose path ends in /sparql into a SparqlEndpointUrl", () => {
  const endpoint = sparqlEndpoint("https://example.org/datasets/bakery/sparql?default-graph-uri=x");
  expect(endpoint).toBeInstanceOf(URL);
  expect(endpoint.href).toBe("https://example.org/datasets/bakery/sparql?default-graph-uri=x");
});

test("sparqlEndpoint refuses any other URL", () => {
  expect(() => sparqlEndpoint("https://example.org/bakery.ttl")).toThrow(
    /does not end in \/sparql/,
  );
  expect(() => sparqlEndpoint(new URL("https://example.org/sparql/bakery.ttl"))).toThrow();
});

test("at runtime, any URL whose path ends in /sparql is an endpoint", () => {
  expect(sparqlEndpointUrl(new URL("https://example.org/sparql"))).toBe(
    "https://example.org/sparql",
  );
  expect(sparqlEndpointUrl(new URL("https://example.org/bakery.ttl"))).toBeUndefined();
});

test("a string is never an endpoint: it is RDF text", () => {
  expect(sparqlEndpointUrl("https://example.org/sparql")).toBeUndefined();
});
