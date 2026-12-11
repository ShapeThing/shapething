import type { NamedNode, Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { rdf } from "@/helpers/namespaces.ts";
import { selectBindings, type QuerySource } from "@/helpers/queryEngine.ts";

// How a SPARQL endpoint (types/RdfSource.ts's SparqlEndpointUrl) is loaded as one of the graph
// props, where a URL to a file would be fetched whole:
// - with the SPARQL Protocol's default-graph-uri parameter, the graph it names is loaded whole,
//   through one CONSTRUCT (sparqlGraphUrl);
// - without one, as dataGraph only: the focus node's description, fetched by
//   @shapething/resource-fetcher, guided by the shapes graph (fetchResourceDescription).

/**
 * The URL that loads `endpoint`'s default-graph-uri graph whole - a SPARQL Protocol GET of a
 * CONSTRUCT of every triple - or undefined when the endpoint names no graph.
 */
export function sparqlGraphUrl(endpoint: string): URL | undefined {
  const url = new URL(endpoint);
  if (!url.searchParams.has("default-graph-uri")) return undefined;
  url.searchParams.set("query", "CONSTRUCT { ?s ?p ?o } WHERE { ?s ?p ?o }");
  return url;
}

/**
 * The description of `focusNode` on `endpoint`: its own triples and, through blank nodes and the
 * paths of the node shapes that target it, what hangs off it - fetched the way
 * @shapething/resource-fetcher does it, so blank nodes come out whole. The node shapes are
 * `nodeShapes` when given, else the shapes of `shapesGraph` that target the focus node by the
 * rdf:types the endpoint holds for it (see targetingShapes). The triples land in the default graph,
 * whichever graph they came from.
 */
export async function fetchResourceDescription({
  endpoint,
  focusNode,
  shapesGraph,
  nodeShapes,
  targetingShapes,
  corsProxyUrl,
}: {
  endpoint: string;
  focusNode: Quad_Subject;
  shapesGraph: RdfStore;
  nodeShapes: Term[];
  // resolution/targets.ts's shapesTargetingNode, passed in: it reads the focus node's rdf:types
  // from the given store, here one holding just the types the endpoint has for it.
  targetingShapes: (typesGraph: RdfStore) => Term[];
  corsProxyUrl?: string;
}): Promise<RdfStore> {
  const source: QuerySource = { kind: "endpoint", url: endpoint };
  const shapeIris = (
    nodeShapes.length > 0
      ? nodeShapes
      : targetingShapes(await typesOf(focusNode, source, corsProxyUrl))
  ).filter((shape): shape is NamedNode => shape.termType === "NamedNode");

  const { ResourceFetcher } = await import("@shapething/resource-fetcher");
  const fetch = async (useNamedGraphs: boolean) => {
    const fetcher = new ResourceFetcher({
      resourceIri: focusNode,
      queryBindings: (query) => selectBindings(query, source, { corsProxyUrl }),
      ...(shapeIris.length > 0 ? { shapesGraph: shapesGraph.asDataset(), shapeIris } : {}),
      useNamedGraphs,
    });
    return (await fetcher.execute()).results;
  };
  // Its queries look in named graphs; an endpoint that keeps its data in the default graph gives
  // nothing there, and is asked again without GRAPH.
  let quads = await fetch(true);
  if (quads.length === 0) quads = await fetch(false);

  const store = RdfStore.createDefault();
  for (const quad of quads) {
    store.addQuad(factory.quad(quad.subject, quad.predicate, quad.object as Quad_Object));
  }
  return store;
}

/** A store of the focus node's rdf:type triples on the endpoint, in any graph. */
async function typesOf(
  focusNode: Quad_Subject,
  source: QuerySource,
  corsProxyUrl: string | undefined,
): Promise<RdfStore> {
  const iri = `<${focusNode.value}>`;
  const bindings = await selectBindings(
    `SELECT DISTINCT ?type WHERE { { ${iri} a ?type } UNION { GRAPH ?g { ${iri} a ?type } } }`,
    source,
    { corsProxyUrl },
  );
  const store = RdfStore.createDefault();
  for (const binding of bindings) {
    const type = binding.get("type");
    if (type) store.addQuad(factory.quad(focusNode, rdf("type"), type as Quad_Object));
  }
  return store;
}
