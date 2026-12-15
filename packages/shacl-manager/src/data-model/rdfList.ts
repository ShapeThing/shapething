import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { factory, type Resource } from "./rdf.ts";

const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
const first = factory.namedNode(`${RDF}first`);
const rest = factory.namedNode(`${RDF}rest`);
const unionOf = factory.namedNode("http://www.w3.org/2002/07/owl#unionOf");

// The items of an RDF list, up to where it ends, breaks off or loops.
export function rdfListItems(store: RdfStore, list: Term): Term[] {
  const items: Term[] = [];
  const seen = new Set<string>();
  let node = list;
  while (!(node.termType === "NamedNode" && node.value === `${RDF}nil`) && !seen.has(node.value)) {
    seen.add(node.value);
    const item = store.getQuads(node, first)[0]?.object;
    const next = store.getQuads(node, rest)[0]?.object;
    if (!item || !next) break;
    items.push(item);
    node = next;
  }
  return items;
}

// The classes an anonymous `[ owl:unionOf ( A B ) ]` stands for, nested unions flattened: what a
// property with it as domain (or range) is about. Empty for anything else.
export function unionMembers(store: RdfStore, term: Term, seen = new Set<string>()): Resource[] {
  if (term.termType !== "BlankNode" || seen.has(term.value)) return [];
  seen.add(term.value);
  return store.getQuads(term, unionOf).flatMap(({ object }) =>
    rdfListItems(store, object).flatMap((item): Resource[] => {
      if (item.termType === "NamedNode") return [item];
      if (item.termType !== "BlankNode") return [];
      const nested = unionMembers(store, item, seen);
      return nested.length ? nested : [item];
    }),
  );
}
