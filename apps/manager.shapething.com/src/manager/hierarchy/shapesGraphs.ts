import type { NamedNode } from "@rdfjs/types";
import { createContext, use } from "react";
import { RdfStore } from "rdf-stores";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { loadDataModel, type LoadGraph } from "../data-model/loadDataModel.ts";
import { isVisualisationGraph, vocabulariesOf } from "../data-model/vocabularies.ts";
import { visualisationShapes } from "../visualisations/shapes.ts";
import { hierarchiesOf, type Hierarchy } from "./roles.ts";

// The other shapes graphs of the open data graph, with their imports, in one store: the ones the
// host loaded for it. Undefined for a graph that has none; the graph's own shapes are not in here,
// see useShapesGraphs.
export const ShapesGraphsContext = createContext<Promise<RdfStore> | undefined>(undefined);

// The shapes that describe the open graph's data: the shapes graphs the host loaded, the graph's
// own when it is a sh:ShapesGraph itself, or both in one store. A graph that is a data model and a
// data graph at once describes its own data, and its own shapes are read from the data model as it
// is now, so a shape edited here describes the data at once - no save, no reload. Undefined when
// there are no shapes at all. A graph of saved queries has the manager's own shapes instead.
export function useShapesGraphs(): Promise<RdfStore> | undefined {
  const loaded = use(ShapesGraphsContext);
  const dataModel = useDataModel();
  if (isVisualisationGraph(dataModel)) return ownShapes(visualisationShapes());
  // What the graph says about itself right now, edits included.
  const own = vocabulariesOf(dataModel).shacl ? dataModel.store : undefined;
  if (!own) return loaded;
  return loaded ? mergedShapes(own, loaded) : ownShapes(own);
}

// The same promise for the same store, fulfilled from the start: a component reading it with use()
// must not suspend on a promise that is new on every render, which would never settle for it.
const ownPromises = new WeakMap<RdfStore, Promise<RdfStore>>();

function ownShapes(store: RdfStore): Promise<RdfStore> {
  let promise = ownPromises.get(store);
  if (!promise) {
    promise = Object.assign(Promise.resolve(store), { status: "fulfilled", value: store });
    ownPromises.set(store, promise);
  }
  return promise;
}

// The own shapes and the loaded ones in one store, since the hierarchies are read from a single
// store (hierarchiesOfShapes); the same promise for the same pair.
const mergedPromises = new WeakMap<RdfStore, WeakMap<Promise<RdfStore>, Promise<RdfStore>>>();

function mergedShapes(own: RdfStore, loaded: Promise<RdfStore>): Promise<RdfStore> {
  let byLoaded = mergedPromises.get(own);
  if (!byLoaded) mergedPromises.set(own, (byLoaded = new WeakMap()));
  let promise = byLoaded.get(loaded);
  if (!promise) {
    promise = loaded.then((store) => {
      const merged = RdfStore.createDefault();
      for (const quad of own.getQuads()) merged.addQuad(quad);
      for (const quad of store.getQuads()) merged.addQuad(quad);
      return merged;
    });
    byLoaded.set(loaded, promise);
  }
  return promise;
}

export async function loadShapesGraphs(
  graphs: NamedNode[],
  loadGraph: LoadGraph,
): Promise<RdfStore> {
  const store = RdfStore.createDefault();
  const loaded = await Promise.all(
    graphs.map((graph) =>
      loadDataModel(graph, loadGraph).catch((error) => {
        console.warn(`[manager] Could not load the shapes graph <${graph.value}>:`, error);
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
