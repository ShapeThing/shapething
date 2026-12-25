import type { BlankNode, NamedNode, Term } from "@rdfjs/types";
import { DataFactory } from "rdf-data-factory";

export const factory = new DataFactory();

// A node the manager shows on a page of its own: a class, shape, property, constraint, rule...
export type Resource = NamedNode | BlankNode;

// A triple term (what a reifier reifies) by the terms in it: its own value is empty.
export const termKey = (term: Term): string =>
  term.termType === "Quad"
    ? `<<${termKey(term.subject)} ${termKey(term.predicate)} ${termKey(term.object)}>>`
    : `${term.termType} ${term.value}`;
