import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { rdfListItems } from "../data-model/rdfList.ts";

const OWL = "http://www.w3.org/2002/07/owl#";
const subClassOf = factory.namedNode("http://www.w3.org/2000/01/rdf-schema#subClassOf");
const equivalentClass = factory.namedNode(`${OWL}equivalentClass`);
const intersectionOf = factory.namedNode(`${OWL}intersectionOf`);
const unionOf = factory.namedNode(`${OWL}unionOf`);
const disjointUnionOf = factory.namedNode(`${OWL}disjointUnionOf`);
const rdfFirst = factory.namedNode("http://www.w3.org/1999/02/22-rdf-syntax-ns#first");
const rdfRest = factory.namedNode("http://www.w3.org/1999/02/22-rdf-syntax-ns#rest");

const isNamed = (term: Term): term is Resource & { termType: "NamedNode" } =>
  term.termType === "NamedNode";

// The RDF list `node` is an item of, walked back to its head.
function listHeads(store: RdfStore, item: Term): Term[] {
  const heads: Term[] = [];
  const seen = new Set<string>();
  const queue = store.getQuads(null, rdfFirst, item).map((quad) => quad.subject as Term);
  while (queue.length > 0) {
    const cell = queue.shift()!;
    if (seen.has(cell.value)) continue;
    seen.add(cell.value);
    const previous = store.getQuads(null, rdfRest, cell);
    if (previous.length === 0) heads.push(cell);
    queue.push(...previous.map((quad) => quad.subject as Term));
  }
  return heads;
}

// A class's direct named superclasses, as the sidebar's class queries nest them (classes.rq):
// rdfs:subClassOf; A ≡ B ∩ … or A ⊑ B ∩ … puts A under B; C ≡ A ∪ B and C owl:disjointUnionOf
// ( A B ) put A and B under C.
export function directSuperClasses(store: RdfStore, cls: Resource): Resource[] {
  const parents: Resource[] = [];
  const push = (term: Term) => {
    if (isNamed(term) && !term.equals(cls) && !parents.some((known) => known.equals(term))) {
      parents.push(term);
    }
  };
  for (const { object } of store.getQuads(cls, subClassOf)) push(object);
  for (const predicate of [equivalentClass, subClassOf]) {
    for (const { object } of store.getQuads(cls, predicate)) {
      for (const { object: list } of store.getQuads(object, intersectionOf)) {
        rdfListItems(store, list).forEach(push);
      }
    }
  }
  for (const head of listHeads(store, cls)) {
    for (const { subject } of store.getQuads(null, disjointUnionOf, head)) push(subject);
    for (const { subject: union } of store.getQuads(null, unionOf, head)) {
      for (const { subject } of store.getQuads(null, equivalentClass, union)) push(subject);
    }
  }
  return parents;
}

// Every superclass, nearest first (breadth first), each once; a cycle ends where it closes.
export function superClasses(store: RdfStore, cls: Resource): Resource[] {
  const seen = new Set([termKey(cls)]);
  const result: Resource[] = [];
  const queue = [cls];
  while (queue.length > 0) {
    for (const parent of directSuperClasses(store, queue.shift()!)) {
      if (seen.has(termKey(parent))) continue;
      seen.add(termKey(parent));
      result.push(parent);
      queue.push(parent);
    }
  }
  return result;
}
