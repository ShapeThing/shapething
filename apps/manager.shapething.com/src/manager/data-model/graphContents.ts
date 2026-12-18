import type { Quad } from "@rdfjs/types";
import { rdf } from "@shapething/shacl-renderer";

const skos = (local: string) => `http://www.w3.org/2004/02/skos/core#${local}`;

// What a graph holds, to say so before it is opened: its size, and the instances a lens shows.
export type GraphContents = { triples: number; concepts: number; conceptSchemes: number };

export function graphContents(quads: Quad[]): GraphContents {
  const concepts = new Set<string>();
  const conceptSchemes = new Set<string>();
  for (const { subject, predicate, object } of quads) {
    if (!predicate.equals(rdf("type"))) continue;
    if (object.value === skos("Concept")) concepts.add(subject.value);
    else if (object.value === skos("ConceptScheme")) conceptSchemes.add(subject.value);
  }
  return { triples: quads.length, concepts: concepts.size, conceptSchemes: conceptSchemes.size };
}
