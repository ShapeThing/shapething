import type { NamedNode } from "@rdfjs/types";
import { rdfs } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";

// The classes and every class below them (rdfs:subClassOf, at any depth) in the store: what an
// instance of the classes may be typed with, as SHACL's class targets have it.
export function withSubClasses(classes: NamedNode[], store: RdfStore): NamedNode[] {
  const found = new Map(classes.map((cls) => [cls.value, cls]));
  // A Map hands out what is added while it is iterated, so this walks down to the last class, and
  // a class that is below itself only once.
  for (const cls of found.values()) {
    for (const { subject } of store.getQuads(null, rdfs("subClassOf"), cls, null)) {
      if (subject.termType === "NamedNode" && !found.has(subject.value)) {
        found.set(subject.value, subject);
      }
    }
  }
  return [...found.values()];
}
