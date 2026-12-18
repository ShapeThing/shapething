import type { NamedNode } from "@rdfjs/types";
import { owl, rdf, sh } from "@shapething/shacl-renderer";
import { createContext, use } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";

// The types a graph has by its links, which the graph itself need not say: a graph a shapes graph
// names with sh:dataGraph is a sh:DataGraph (its range), one that names a shapes graph with
// sh:shapesGraph too (its domain). From the host, which sees the other graphs.
export const LinkedGraphTypesContext = createContext<NamedNode[]>([]);

// Which sidebar a graph opens with: the data model lens for an ontology or shapes graph, the data
// lenses for a graph that is only a data graph. A graph that declares neither yet, such as a new
// one, opens with the data model sidebar (see isDataModel for whether it actually is one).
export type GraphLens = "data-model" | "data";

// The word for a kind of graph the manager names itself, as a message id: an owl:Ontology, a
// sh:ShapesGraph, a sh:DataGraph. Undefined for any other type, which goes by its term label.
export function graphKindMessage(type: { value: string }): string | undefined {
  if (type.value === owl("Ontology").value) return "ontology";
  if (type.value === sh("ShapesGraph").value) return "shapes-graph";
  if (type.value === sh("DataGraph").value) return "data-graph";
  return undefined;
}

// The graph's types, what it declares itself (also while it is being edited) and what its links
// make it, the lens it opens with, and whether it is a data model at all: an owl:Ontology or a
// sh:ShapesGraph, declared or by its links. A graph that declares none of the kinds is neither a
// data model nor a data graph until it says so.
export function useGraphTypes(): {
  types: NamedNode[];
  linked: NamedNode[];
  lens: GraphLens;
  isDataModel: boolean;
} {
  const linked = use(LinkedGraphTypesContext);
  const { dataModelIRI, store } = useDataModel();
  const types = new Map<string, NamedNode>();
  for (const { object } of store.getQuads(dataModelIRI, rdf("type"), null, dataModelIRI)) {
    if (object.termType === "NamedNode") types.set(object.value, object);
  }
  for (const type of linked) types.set(type.value, type);
  const is = (type: NamedNode) => types.has(type.value);
  const isDataModel = is(owl("Ontology")) || is(sh("ShapesGraph"));
  const lens: GraphLens = is(sh("DataGraph")) && !isDataModel ? "data" : "data-model";
  return { types: [...types.values()], linked, lens, isDataModel };
}
