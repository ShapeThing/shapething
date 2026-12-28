import type { Quad } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";

/**
 * `quads` in a store of their own, as SubmitResult.dataGraph. Vocabulary merged in from owl:imports
 * (see Environment.importedDataGraph) isn't the embedder's own data, so it's left out. It never
 * shows up in a submit's additions (it was already part of the mount-time snapshot); removing one
 * does show up in deletions.
 */
export function withoutImported(quads: Quad[], importedDataGraph: RdfStore | undefined): RdfStore {
  const store = RdfStore.createDefault();
  for (const quad of quads) {
    const isImported =
      importedDataGraph !== undefined &&
      importedDataGraph.getQuads(quad.subject, quad.predicate, quad.object, quad.graph).length > 0;
    if (!isImported) store.addQuad(quad);
  }
  return store;
}
