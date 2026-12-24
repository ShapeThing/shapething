import { sh } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { predecessorOf } from "../data-model/storeCache.ts";
import { isVisualisationGraph } from "../data-model/vocabularies.ts";
import { isPartOf } from "./folders.ts";

const copies = new WeakMap<RdfStore, RdfStore>();

// The data for the renderers that show a graph: for saved queries, without their text, which only the
// editor shows, and the folders things are in, which the tree does. The same store as before an edit of
// those alone, as a renderer starts over for another one: the facets and the page around the editor
// stay as they are while a query is edited or moved.
export function shownData(dataModel: DataModel): RdfStore {
  const { store } = dataModel;
  if (!isVisualisationGraph(dataModel)) return store;
  let copy = copies.get(store);
  if (!copy) {
    copy = RdfStore.createDefault();
    for (const quad of store.readQuads(null, null, null, null)) {
      if (!quad.predicate.equals(sh("select")) && !quad.predicate.equals(isPartOf)) {
        copy.addQuad(quad);
      }
    }
    const before = previousCopy(store);
    if (before && sameQuads(before, copy)) copy = before;
    copies.set(store, copy);
  }
  return copy;
}

function previousCopy(store: RdfStore): RdfStore | undefined {
  for (let older = predecessorOf(store); older; older = predecessorOf(older)) {
    const copy = copies.get(older);
    if (copy) return copy;
  }
  return undefined;
}

const sameQuads = (a: RdfStore, b: RdfStore): boolean =>
  a.size === b.size &&
  b
    .getQuads()
    .every(
      ({ subject, predicate, object, graph }) =>
        a.countQuads(subject, predicate, object, graph) > 0,
    );
