import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { termKey } from "@/helpers/termKey.ts";

// Whether one of `nodes` can be reached from `starts`, as the nodes a nested form edits are. Not
// through `focusNode`: what hangs from that belongs to its other properties.
export function reaches(dataGraph: RdfStore, starts: Term[], nodes: Set<string>, focusNode: Term) {
  const seen = new Set([termKey(focusNode)]);
  const queue = [...starts];
  for (let node = queue.pop(); node; node = queue.pop()) {
    if (node.termType !== "NamedNode" && node.termType !== "BlankNode") continue;
    const key = termKey(node);
    if (seen.has(key)) continue;
    if (nodes.has(key)) return true;
    seen.add(key);
    for (const { object } of dataGraph.getQuads(node, null, null)) queue.push(object);
  }
  return false;
}
