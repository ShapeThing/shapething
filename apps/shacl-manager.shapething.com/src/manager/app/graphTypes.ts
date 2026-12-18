import type { NamedNode } from "@rdfjs/types";
import { owl, rdf, sh } from "@shapething/shacl-renderer";
import { createContext, use } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";

// The types a graph has by its links, which the graph itself need not say: a graph a shapes graph
// names with sh:dataGraph is a sh:DataGraph (its range), one that names a shapes graph with
// sh:shapesGraph too (its domain). From the host, which sees the other graphs.
export const LinkedGraphTypesContext = createContext<NamedNode[]>([]);

// Which sidebar a graph opens with: the data model lens for an ontology or shapes graph, the data
// lenses for a graph that is only a data graph. A graph that is neither yet, such as a new one,
// is a data model.
export type GraphLens = "data-model" | "data";

// The graph's types, what it declares itself (also while it is being edited) and what its links
// make it, and the lens they open it with.
export function useGraphTypes(): { types: NamedNode[]; linked: NamedNode[]; lens: GraphLens } {
  const linked = use(LinkedGraphTypesContext);
  const { dataModelIRI, store } = useDataModel();
  const types = new Map<string, NamedNode>();
  for (const { object } of store.getQuads(dataModelIRI, rdf("type"), null, dataModelIRI)) {
    if (object.termType === "NamedNode") types.set(object.value, object);
  }
  for (const type of linked) types.set(type.value, type);
  const is = (type: NamedNode) => types.has(type.value);
  const lens: GraphLens =
    is(sh("DataGraph")) && !is(owl("Ontology")) && !is(sh("ShapesGraph")) ? "data" : "data-model";
  return { types: [...types.values()], linked, lens };
}
