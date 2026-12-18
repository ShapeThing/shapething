import type { NamedNode } from "@rdfjs/types";
import { createContext } from "react";
import { RdfStore } from "rdf-stores";
import { loadDataModel, type LoadGraph } from "../data-model/loadDataModel.ts";
import { hierarchiesOf, type Hierarchy } from "./roles.ts";

// The shapes graphs of the open data graph, with their imports, in one store: what its data
// sidebar reads the hierarchies from. Undefined for a graph that isn't a data graph.
export const ShapesGraphsContext = createContext<Promise<RdfStore> | undefined>(undefined);

export async function loadShapesGraphs(
  graphs: NamedNode[],
  loadGraph: LoadGraph,
): Promise<RdfStore> {
  const store = RdfStore.createDefault();
  const loaded = await Promise.all(
    graphs.map((graph) =>
      loadDataModel(graph, loadGraph).catch((error) => {
        console.warn(`[shacl-manager] Could not load the shapes graph <${graph.value}>:`, error);
        return undefined;
      }),
    ),
  );
  for (const dataModel of loaded) {
    for (const quad of dataModel?.store.readQuads(null, null, null, null) ?? []) {
      store.addQuad(quad);
    }
  }
  return store;
}

const hierarchies = new WeakMap<RdfStore, Hierarchy[]>();

// The same hierarchies for the same store, so what is cached by them stays.
export function hierarchiesOfShapes(store: RdfStore): Hierarchy[] {
  let found = hierarchies.get(store);
  if (!found) hierarchies.set(store, (found = hierarchiesOf(store)));
  return found;
}
