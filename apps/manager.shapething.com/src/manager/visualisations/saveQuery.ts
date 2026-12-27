import type { NamedNode, Quad } from "@rdfjs/types";
import { rdf, rdfs, sh } from "@shapething/shacl-renderer";
import { NEW_RESOURCE_PATH, resourcePath } from "../app/paths.ts";
import { visualisationGraph } from "../data-model/graphRoles.ts";
import { factory } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { queryFormOf } from "./queryText.ts";

// What a query over a host's dataset can be saved as: by itself, or with something drawn of it, by the kind
// its create route has (NewItemButton).
export const saveKinds = [
  "query",
  "table",
  "chart",
  "time-series",
  "matrix",
  "calendar",
  "timeline",
  "map",
  "gallery",
  "network",
] as const;
export type SaveKind = (typeof saveKinds)[number];

export type QueryToSave = {
  // In the language of the interface.
  name: string;
  language: string;
  text: string;
  kind: SaveKind;
};

// The parameter of a create route with the query to draw.
export const QUERY_PARAM = "query";

// The query as a st:Query in `graph`, which names itself `iri`, and the manager's page to open there: that of
// the query, or the form of what is drawn of it, which has the query filled in.
export function querySaved(
  { name, language, text, kind }: QueryToSave,
  graph: NamedNode,
  iri: NamedNode = graph,
): { quads: Quad[]; page: string } {
  const namespace = /[#/]$/.test(iri.value) ? iri.value : `${iri.value}#`;
  const query = factory.namedNode(`${namespace}query-${crypto.randomUUID().slice(0, 8)}`);
  const segment = encodeURIComponent(query.value);
  return {
    quads: [
      factory.quad(query, rdf("type"), st("Query"), graph),
      factory.quad(query, rdfs("label"), factory.literal(name, language), graph),
      // The prefixes declared on the graph's own page, as a new query there has.
      factory.quad(query, sh("prefixes"), iri, graph),
      factory.quad(query, queryFormOf(text), factory.literal(text), graph),
    ],
    page:
      kind === "query"
        ? resourcePath(segment)
        : `${NEW_RESOURCE_PATH}/${kind}?${QUERY_PARAM}=${segment}`,
  };
}

// What makes a new graph one to keep queries in.
export const visualisationGraphQuad = (graph: NamedNode): Quad =>
  factory.quad(graph, rdf("type"), visualisationGraph, graph);
