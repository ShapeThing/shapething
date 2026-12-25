import type { Quad_Subject } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { termKey } from "@/helpers/termKey.ts";

/**
 * Removes every statement about `node`, and about any blank node only reachable through them (e.g.
 * a group's st:color [ ... ]).
 */
export function removeNode(
  node: Quad_Subject,
  dataGraph: RdfStore,
  seen: Set<string> = new Set(),
): void {
  if (seen.has(termKey(node))) return;
  seen.add(termKey(node));
  for (const quad of dataGraph.getQuads(node)) {
    dataGraph.removeQuad(quad);
    const { object } = quad;
    if (object.termType === "BlankNode" && dataGraph.getQuads(null, null, object).length === 0) {
      removeNode(object, dataGraph, seen);
    }
  }
}
