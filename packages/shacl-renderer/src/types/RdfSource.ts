import type { DatasetCore, Quad } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";

declare const sparqlEndpointBrand: unique symbol;

// A SPARQL endpoint: a URL whose path ends in /sparql, made by sparqlEndpoint(), which checks that.
// It is never loaded whole: as dataEndpoint it is queried, as a graph prop the graph its
// default-graph-uri names is loaded, or as dataGraph without one the focus node's description (see
// preprocess/sparqlGraphs.ts). The brand exists for TypeScript only: at runtime any URL whose path
// ends in /sparql is read as an endpoint (see sparqlEndpointUrl), so one is never fetched as a file.
export type SparqlEndpointUrl = URL & { readonly [sparqlEndpointBrand]: true };

/** `url` as a SparqlEndpointUrl. Throws when its path does not end in /sparql. */
export function sparqlEndpoint(url: string | URL): SparqlEndpointUrl {
  const endpoint = new URL(url);
  if (!endpoint.pathname.endsWith("/sparql")) {
    throw new Error(`${endpoint.href} is not a SPARQL endpoint: its path does not end in /sparql`);
  }
  return endpoint as SparqlEndpointUrl;
}

// A list is one or more sources to merge into a single store (e.g. several fixture files combined
// into one shapesGraph/dataGraph). Distinguished at runtime from a literal Quad[] source by
// inspecting the array's first element - see resolveRdfSources.ts's isQuad().
export type RdfSource =
  | SparqlEndpointUrl
  | RdfStore
  | URL
  | string
  | Quad[]
  | DatasetCore
  | readonly RdfSource[];

/** The endpoint's URL, as a string, when `source` is a URL whose path ends in /sparql. */
export function sparqlEndpointUrl(source: unknown): string | undefined {
  return source instanceof URL && source.pathname.endsWith("/sparql") ? source.href : undefined;
}
