import type { Quad, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { factory } from "@/helpers/factory.ts";
import { rdf } from "@/helpers/namespaces.ts";
import { removeNode } from "@/helpers/removeNode.ts";

/**
 * The triple term of a statement (RDF 1.2): the statement without its graph, which is what a
 * reifier points at with rdf:reifies.
 */
export const tripleTerm = ({ subject, predicate, object }: Quad): Quad =>
  factory.quad(subject, predicate, object);

const reifyingQuads = (triple: Quad, dataGraph: RdfStore): Quad[] =>
  dataGraph.getQuads(null, rdf("reifies"), triple as Term);

/** The reifiers of a statement: the nodes that say something about it, `r rdf:reifies <<( s p o )>>`. */
export const reifiersOf = (triple: Quad, dataGraph: RdfStore): Quad_Subject[] =>
  dedupeTerms(reifyingQuads(triple, dataGraph).map((quad) => quad.subject)) as Quad_Subject[];

/** Lets what reified `from` reify `to` instead: a statement whose value was edited keeps its reifiers. */
export function moveReifiers(from: Quad, to: Quad, dataGraph: RdfStore): void {
  for (const quad of reifyingQuads(from, dataGraph)) {
    dataGraph.removeQuad(quad);
    dataGraph.addQuad(factory.quad(quad.subject, quad.predicate, to, quad.graph));
  }
}

/**
 * Takes `reifier` off a statement. What it says is removed with it, unless it is still in use: it
 * reifies another statement too, or something else points at it.
 */
export function removeReifier(reifier: Quad_Subject, triple: Quad, dataGraph: RdfStore): void {
  for (const quad of dataGraph.getQuads(reifier, rdf("reifies"), triple as Term)) {
    dataGraph.removeQuad(quad);
  }
  const inUse =
    dataGraph.getQuads(reifier, rdf("reifies")).length > 0 ||
    dataGraph.getQuads(null, null, reifier).length > 0;
  if (!inUse) removeNode(reifier, dataGraph);
}

/** Removes every reifier of a statement that is itself removed: nothing would show them anymore. */
export function removeReifiers(triple: Quad, dataGraph: RdfStore): void {
  for (const reifier of reifiersOf(triple, dataGraph)) removeReifier(reifier, triple, dataGraph);
}
