import type { Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { Writer } from "n3";
import { geosparqlExtensionFunctions } from "@/helpers/geosparqlFunctions.ts";
import { getQueryEngine } from "@/helpers/queryEngine.ts";

function termToJson(term: Term): Record<string, string> {
  switch (term.termType) {
    case "NamedNode":
      return { type: "uri", value: term.value };
    case "BlankNode":
      return { type: "bnode", value: term.value };
    case "Literal":
      return term.language
        ? { type: "literal", value: term.value, "xml:lang": term.language }
        : { type: "literal", value: term.value, datatype: term.datatype.value };
    default:
      return { type: "literal", value: term.value };
  }
}

// The quads of `graph`, as the default graph.
function graphAsDefault(store: RdfStore, graph: string): RdfStore {
  const scoped = RdfStore.createDefault();
  for (const quad of store.getQuads(null, null, null, factory.namedNode(graph))) {
    scoped.addQuad(factory.quad(quad.subject, quad.predicate, quad.object));
  }
  return scoped;
}

/**
 * A `fetch` that behaves like a SPARQL 1.1 Protocol endpoint serving `store` - every request's
 * query is answered by running it through Comunica against the local store (a CONSTRUCT as
 * N-Triples), with GeoSPARQL
 * functions available the way a real GeoSPARQL-capable endpoint would have them. Lets tests run
 * the exact endpoint code path (Environment.dataEndpoint: query text shipped over HTTP, SPARQL
 * JSON results parsed back) without a server. A default-graph-uri parameter scopes a query to that
 * named graph of `store`, as on a real endpoint. `requests` records every query text received.
 */
export function sparqlEndpointFetch(store: RdfStore): typeof fetch & { requests: string[] } {
  const requests: string[] = [];
  const endpointFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const body = init?.body ? new URLSearchParams(init.body.toString()) : undefined;
    const query = body?.get("query") ?? url.searchParams.get("query") ?? "";
    requests.push(query);
    // SPARQL Protocol: default-graph-uri makes that named graph the query's default graph.
    const defaultGraph =
      body?.get("default-graph-uri") ?? url.searchParams.get("default-graph-uri") ?? undefined;

    const engine = await getQueryEngine();
    const result = await engine.query(query, {
      sources: [defaultGraph ? graphAsDefault(store, defaultGraph) : store],
      extensionFunctions: geosparqlExtensionFunctions,
    });
    // Served as application/sparql-results+json, like a real endpoint - fetch-sparql-endpoint
    // rejects a plain application/json response as an unknown results format.
    const headers = { "content-type": "application/sparql-results+json" };
    if (result.resultType === "boolean") {
      return new Response(JSON.stringify({ head: {}, boolean: await result.execute() }), {
        headers,
      });
    }
    if (result.resultType === "quads") {
      const quads = await (await result.execute()).toArray();
      const writer = new Writer({ format: "N-Triples" });
      writer.addQuads(quads);
      const text = await new Promise<string>((resolve, reject) =>
        writer.end((error, output) => (error ? reject(error) : resolve(output ?? ""))),
      );
      return new Response(text, { headers: { "content-type": "application/n-triples" } });
    }
    if (result.resultType !== "bindings") throw new Error("shim only answers SELECT/ASK/CONSTRUCT");

    const variables = (await result.metadata()).variables.map((variable) => variable.value);
    const bindings = await (await result.execute()).toArray();
    return new Response(
      JSON.stringify({
        head: { vars: variables },
        results: {
          bindings: bindings.map((binding) =>
            Object.fromEntries(
              [...binding].map(([variable, term]) => [variable.value, termToJson(term)]),
            ),
          ),
        },
      }),
      { headers },
    );
  };
  return Object.assign(endpointFetch as typeof fetch, { requests });
}
