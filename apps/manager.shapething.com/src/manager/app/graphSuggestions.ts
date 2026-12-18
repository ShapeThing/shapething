import type { NamedNode } from "@rdfjs/types";
import { createContext, use } from "react";

// A graph of the host's dataset, such as a data graph a data model may name with sh:dataGraph: its
// IRI, and the label to show it by - its title when it has one.
export type GraphSuggestion = { iri: NamedNode; label?: string };

// The graphs of the host's dataset, offered as st:searchValues on the manager's fields that name a
// graph (sh:dataGraph, sh:shapesGraph). Empty without a host that has any.
export const GraphSuggestionsContext = createContext<GraphSuggestion[]>([]);

export function useGraphSuggestions(): GraphSuggestion[] {
  return use(GraphSuggestionsContext);
}

// `turtle` with the host's graphs offered as st:searchValues on sh:dataGraph and sh:shapesGraph: an
// IRI field searches them (as results, headed `heading`), rather than listing them before anything
// is typed. Each field is added as a co-path property shape, which SHACL merges with the property
// the shape already declares (propertiesForShape groups them by path), so its st:searchValues joins
// that field's own. Each graph's label is declared on it, so a result reads as its title rather
// than its IRI. Unchanged when there is no graph to offer.
export function withGraphSearchValues(
  turtle: string,
  graphs: GraphSuggestion[],
  heading: string,
): string {
  if (graphs.length === 0) return turtle;
  const values = graphs.map(({ iri }) => `<${iri.value}>`).join(" ");
  // A JSON string is a valid Turtle literal: the same "\""/backslash/control-character escapes.
  const group = `[ rdfs:label ${JSON.stringify(heading)} ; rdf:value ( ${values} ) ]`;
  const labels = graphs
    .filter(({ label }) => label)
    .map(({ iri, label }) => `<${iri.value}> rdfs:label ${JSON.stringify(label)} .`)
    .join("\n");
  return `${turtle}
meta:namedGraph
    sh:property [ sh:path sh:dataGraph ; st:searchValues ${group} ] ;
    sh:property [ sh:path sh:shapesGraph ; st:searchValues ${group} ] .
${labels}`;
}
