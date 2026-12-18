import type { Quad_Graph, Quad_Object, Quad_Predicate, Quad_Subject, Term } from "@rdfjs/types";
import { sh } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { factory } from "../data-model/rdf.ts";

// The facets' filter shape (facetShape.ts), kept in localStorage (app/storage.ts) so a reload opens
// the same narrowing instead of the facets starting empty. Stored as the shape's quads, each term as
// a compact tuple, the way data-model's importCache writes an imported graph to IndexedDB - the
// terms a filter shape is made of (IRIs, blank nodes, literals, RDF lists) all survive the round
// trip, blank nodes included.

type StoredTerm = ["N", string] | ["B", string] | ["L", string, string, string] | ["D"];
type StoredQuad = [StoredTerm, StoredTerm, StoredTerm, StoredTerm];

const storeTerm = (term: Term): StoredTerm => {
  switch (term.termType) {
    case "NamedNode":
      return ["N", term.value];
    case "BlankNode":
      return ["B", term.value];
    case "Literal":
      return ["L", term.value, term.language, term.datatype.value];
    case "DefaultGraph":
      return ["D"];
    default:
      throw new Error(`Can not store a ${term.termType}`);
  }
};

const reviveTerm = (term: StoredTerm): Term => {
  switch (term[0]) {
    case "N":
      return factory.namedNode(term[1]);
    case "B":
      return factory.blankNode(term[1]);
    case "L":
      return factory.literal(term[1], term[2] || factory.namedNode(term[3]));
    case "D":
      return factory.defaultGraph();
  }
};

// Whether the filter shape narrows anything: an untouched facet form still submits its own root
// triple (createFilterShape seeds it), which means "no filter" - stored as such, never restored as a
// shape that would seed the facets with nothing.
const choosesSomething = (store: RdfStore) =>
  store.getQuads(null, sh("property"), null, null).length > 0;

// Nothing chosen, or what can't be read (an older format, a hand-edited value): no filter, the same
// as a first visit.
export function parseFilterShape(stored: string | null): RdfStore | undefined {
  if (!stored) return undefined;
  try {
    const quads = JSON.parse(stored) as StoredQuad[];
    if (!Array.isArray(quads) || quads.length === 0) return undefined;
    const store = RdfStore.createDefault();
    for (const [subject, predicate, object, graph] of quads) {
      store.addQuad(
        factory.quad(
          reviveTerm(subject) as Quad_Subject,
          reviveTerm(predicate) as Quad_Predicate,
          reviveTerm(object) as Quad_Object,
          reviveTerm(graph) as Quad_Graph,
        ),
      );
    }
    return choosesSomething(store) ? store : undefined;
  } catch {
    return undefined;
  }
}

// The quads as JSON; "[]" when nothing is chosen, which parseFilterShape reads back as no filter.
export function serializeFilterShape(store: RdfStore | undefined): string {
  if (!store || !choosesSomething(store)) return "[]";
  return JSON.stringify(
    store
      .getQuads()
      .map((quad) => [
        storeTerm(quad.subject),
        storeTerm(quad.predicate),
        storeTerm(quad.object),
        storeTerm(quad.graph),
      ]),
  );
}
