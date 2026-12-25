import type { Term } from "@rdfjs/types";
import { select } from "@shapething/shacl-renderer";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { afterEach, expect, test, vi } from "vitest";
import { textsIn } from "./manager/visualisations/termText.ts";
import { sparqlDataset } from "./sparql.ts";

afterEach(() => vi.unstubAllGlobals());

const base = "http://example.org/";

// An endpoint over one named graph, which answers as SPARQL's JSON results have it.
const endpoint = (turtle: string) => {
  const store = RdfStore.createDefault();
  for (const { subject, predicate, object } of new Parser({ baseIRI: base }).parse(turtle)) {
    store.addQuad(DataFactory.quad(subject, predicate, object, DataFactory.namedNode(`${base}g`)));
  }
  const json = (term: Term) =>
    term.termType === "Literal"
      ? { type: "literal", value: term.value, ...(term.language && { "xml:lang": term.language }) }
      : { type: term.termType === "NamedNode" ? "uri" : "bnode", value: term.value };
  return async (_url: string, { body }: { body: string }) => {
    const query = body.startsWith("query=") ? new URLSearchParams(body).get("query")! : body;
    // Its default graph is the union of the named ones, as the request asks.
    const rows = await select(query, store, {}, { unionDefaultGraph: true } as object);
    return Response.json({
      head: { vars: Object.keys(rows[0] ?? {}) },
      results: {
        bindings: rows.map((row) =>
          Object.fromEntries(Object.entries(row).map(([name, term]) => [name, json(term as Term)])),
        ),
      },
    });
  };
};

test("the things of a result at an endpoint have their types and labels", async () => {
  vi.stubGlobal(
    "fetch",
    endpoint(`@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
      <a> a <Thing> ; skos:prefLabel "Een"@nl, "One"@en ; <secret> "x" .
      <Thing> <http://www.w3.org/2000/01/rdf-schema#label> "Thing"@en .`),
  );
  const dataset = sparqlDataset({
    id: "test",
    name: "Test",
    queryUrl: "http://example.org/sparql",
    baseIri: base,
    headers: [],
  });
  const a = DataFactory.namedNode(`${base}a`);
  const { describe } = await dataset.query!("SELECT ?s { ?s ?p ?o }", ["nl"]);
  const store = await describe([a]);
  expect(textsIn(store, ["nl"], "nl")(a)).toBe("Een");
  // No more than is needed.
  expect(store.getQuads(a).map(({ predicate }) => predicate.value.split(/[#/]/).at(-1))).toEqual(
    expect.arrayContaining(["type", "prefLabel"]),
  );
  expect(store.getQuads(a)).toHaveLength(3);
});
