import type { NamedNode, Quad, Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { rdf } from "@/helpers/namespaces.ts";

// Inside a triple term too (`<<( from ex:age 23 )>>`): what reifies a statement about the renamed
// resource keeps reifying it.
const mentions = (term: Term, from: Term): boolean =>
  term.equals(from) ||
  (term.termType === "Quad" && (mentions(term.subject, from) || mentions(term.object, from)));

function swap<T extends Term>(term: T, from: Term, to: Quad_Subject): T {
  if (term.equals(from)) return to as Term as T;
  if (term.termType !== "Quad" || !mentions(term, from)) return term;
  return factory.quad(
    swap(term.subject, from, to) as Quad_Subject,
    term.predicate as NamedNode,
    swap(term.object, from, to) as Quad_Object,
  ) as Term as T;
}

/**
 * `quads` with every occurrence of `from` - as a subject or an object, i.e. the resource itself
 * and every link pointing at it - replaced by `to`. Predicates and graphs are left alone: renaming
 * a resource never renames a property that happens to share its IRI.
 */
export function renameInQuads(quads: Quad[], from: Term, to: Quad_Subject): Quad[] {
  return quads.map((quad) =>
    quad.subject.equals(from) || mentions(quad.object, from)
      ? factory.quad(
          swap(quad.subject, from, to),
          quad.predicate,
          swap(quad.object, from, to),
          quad.graph,
        )
      : quad,
  );
}

/** renameInQuads applied to `store` in place - removing each affected quad, then adding its renamed copy. */
export function renameInStore(store: RdfStore, from: Term, to: Quad_Subject): void {
  const affected = [
    ...store.getQuads(from as Quad_Subject, null, null),
    ...store.getQuads(null, null, from as Quad_Object),
    ...store
      .getQuads(null, rdf("reifies"), null)
      .filter(({ object }) => object.termType === "Quad" && mentions(object, from)),
  ];
  for (const quad of affected) store.removeQuad(quad);
  for (const quad of renameInQuads(affected, from, to)) store.addQuad(quad);
}
