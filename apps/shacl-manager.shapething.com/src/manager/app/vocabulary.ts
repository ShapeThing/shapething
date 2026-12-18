import type { Term } from "@rdfjs/types";

// The vocabularies the manager gives a colour of its own (--st-color-owl, -rdfs, -shacl); the
// .vocabulary-* class puts it in the renderer's contextual --color.
// RDF itself goes with RDFS: rdf:Property and rdfs:Class are the same layer.
export type Vocabulary = "owl" | "rdfs" | "shacl";

const namespaces: [string, Vocabulary][] = [
  ["http://www.w3.org/2002/07/owl#", "owl"],
  ["http://www.w3.org/2000/01/rdf-schema#", "rdfs"],
  ["http://www.w3.org/1999/02/22-rdf-syntax-ns#", "rdfs"],
  ["http://www.w3.org/ns/shacl#", "shacl"],
];

export function vocabularyOf(term: Term): Vocabulary | undefined {
  if (term.termType !== "NamedNode") return undefined;
  return namespaces.find(([namespace]) => term.value.startsWith(namespace))?.[1];
}

// `base` plus the vocabulary's class, if it has one.
export function vocabularyClass(base: string | undefined, vocabulary: Vocabulary | undefined) {
  return [base, vocabulary && `vocabulary-${vocabulary}`].filter(Boolean).join(" ") || undefined;
}
