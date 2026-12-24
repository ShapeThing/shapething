import type { NamedNode } from "@rdfjs/types";
import { owl, rdf, sh } from "@shapething/shacl-renderer";
import { createContext, use } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { dcatDataset, visualisationGraph } from "../data-model/graphRoles.ts";

// The types a graph has by its links, which the graph itself need not say: a graph a shapes graph
// names with sh:dataGraph is a sh:DataGraph (its range), one that names a shapes graph with
// sh:shapesGraph too (its domain). From the host, which sees the other graphs.
export const LinkedGraphTypesContext = createContext<NamedNode[]>([]);

// Which sidebar a graph shows: the data model lens for an ontology or shapes graph, the data lens
// for a data graph and for saved queries. A graph that declares neither yet, such as a new one, gets the data model
// sidebar (see isDataModel for whether it actually is one). A graph that is both has both, to
// switch between (see graphLens.tsx).
export type GraphLens = "data-model" | "data";

// The word for a kind of graph the manager names itself, as a message id: an owl:Ontology, a
// sh:ShapesGraph, a sh:DataGraph. Undefined for any other type, which goes by its term label.
// `metadata`: the type is that of a metadata graph, whose dcat:Dataset is a kind of graph too.
export function graphKindMessage(type: { value: string }, metadata = false): string | undefined {
  if (metadata && type.value === dcatDataset.value) return "graph-kind-metadata";
  if (type.value === owl("Ontology").value) return "graph-kind-knowledge";
  if (type.value === sh("ShapesGraph").value) return "graph-kind-shapes";
  if (type.value === sh("DataGraph").value) return "graph-kind-data";
  if (type.value === visualisationGraph.value) return "graph-kind-visualisations";
  return undefined;
}

// The graph's types, what it declares itself (also while it is being edited) and what its links
// make it, the lenses it has, and whether it is a data model at all: an owl:Ontology or a
// sh:ShapesGraph, declared or by its links. A graph that declares none of the kinds is neither a
// data model nor a data graph until it says so.
export function useGraphTypes(): {
  types: NamedNode[];
  linked: NamedNode[];
  lenses: GraphLens[];
  isDataModel: boolean;
  isVisualisations: boolean;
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
  const isVisualisations = is(visualisationGraph);
  // Queries in folders show as data does: resources in a tree, by the manager's own shapes.
  const isDataGraph = is(sh("DataGraph")) || isVisualisations;
  // The data model's side first, so a graph that is both opens on it, as it always did; a graph
  // that is neither keeps it as the one side it has.
  const lenses: GraphLens[] = [
    ...(isDataModel || !isDataGraph ? (["data-model"] as const) : []),
    ...(isDataGraph ? (["data"] as const) : []),
  ];
  return { types: [...types.values()], linked, lenses, isDataModel, isVisualisations };
}
