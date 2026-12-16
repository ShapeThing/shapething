import type { NamedNode, Quad, Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import { localName, owl, rdf, rdfs, sh, xsd } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { commitEdit, ownQuads } from "./editGraphs.ts";
import type { DataModel } from "./loadDataModel.ts";
import { factory, termKey } from "./rdf.ts";

// The members of a shape that are copied along when they have an IRI of their own: in the copy
// they can be edited too, while the original's stay with the (deactivated) original.
const members = [sh("property"), sh("sparql"), sh("rule")];

// What makes the original a class: not copied, the copy is only a shape.
const classStatements = (quad: Quad) =>
  (quad.predicate.equals(rdf("type")) &&
    (quad.object.equals(owl("Class")) || quad.object.equals(rdfs("Class")))) ||
  quad.predicate.equals(rdfs("subClassOf"));

const isClass = (store: RdfStore, term: Term) =>
  store.countQuads(term, rdf("type"), owl("Class"), null) > 0 ||
  store.countQuads(term, rdf("type"), rdfs("Class"), null) > 0;

// An IRI in the data model's namespace with local name `name`, numbered when taken: used anywhere
// in the data model, or in `taken` (where it is added).
export function freeIri(
  dataModel: DataModel,
  name: string,
  taken: Set<string> = new Set(),
): NamedNode {
  const { dataModelIRI, store } = dataModel;
  const base = /[#/]$/.test(dataModelIRI.value) ? dataModelIRI.value : `${dataModelIRI.value}#`;
  for (let number = 1; ; number++) {
    const iri = factory.namedNode(`${base}${name}${number > 1 ? `-${number}` : ""}`);
    const used =
      taken.has(iri.value) ||
      store.countQuads(iri, null, null, null) > 0 ||
      store.countQuads(null, null, iri, null) > 0;
    if (!used) {
      taken.add(iri.value);
      return iri;
    }
  }
}

// The data model with an editable copy of an imported shape in its own graph, and the original
// switched off with sh:deactivated: the copy replaces it. The copy has a new IRI in the data
// model's namespace; its blank nodes are copied, as are its property shapes, constraints and rules
// with an IRI of their own. A shape that is a class too keeps targeting that class.
export function specialiseShape(
  dataModel: DataModel,
  shape: NamedNode,
): { dataModel: DataModel; copy: NamedNode } {
  const { store, dataModelIRI } = dataModel;
  const imported = (subject: Term) =>
    store
      .getQuads(subject as Quad_Subject, null, null, null)
      .filter((quad) => !quad.graph.equals(dataModelIRI));

  const taken = new Set<string>();
  // Each original with an IRI, by its key, and the IRI of its copy.
  const renamed = new Map<string, { original: NamedNode; iri: NamedNode }>();
  const copy = freeIri(dataModel, localName(shape) || "shape", taken);
  renamed.set(termKey(shape), { original: shape, iri: copy });
  for (const member of members) {
    for (const { object } of imported(shape).filter((quad) => quad.predicate.equals(member))) {
      if (object.termType === "NamedNode" && !renamed.has(termKey(object))) {
        renamed.set(termKey(object), {
          original: object,
          iri: freeIri(dataModel, localName(object) || "shape", taken),
        });
      }
    }
  }

  const blankNodes = new Map<string, Quad_Subject>();
  const added: Quad[] = [];
  const seen = new Set<string>();
  const copyNode = (original: Term, as: Quad_Subject) => {
    if (seen.has(termKey(original))) return;
    seen.add(termKey(original));
    for (const quad of imported(original)) {
      if (quad.predicate.equals(sh("deactivated"))) continue;
      if (original.equals(shape) && classStatements(quad)) continue;
      added.push(factory.quad(as, quad.predicate, object(quad.object), dataModelIRI));
    }
  };
  const object = (term: Quad_Object): Quad_Object => {
    const named = renamed.get(termKey(term));
    if (named) return named.iri;
    if (term.termType !== "BlankNode") return term;
    let blank = blankNodes.get(termKey(term));
    if (!blank) {
      blank = factory.blankNode();
      blankNodes.set(termKey(term), blank);
      copyNode(term, blank);
    }
    return blank as Quad_Object;
  };

  for (const { original, iri } of renamed.values()) copyNode(original, iri);
  if (isClass(store, shape) && store.countQuads(shape, sh("targetClass"), shape, null) === 0) {
    added.push(factory.quad(copy, sh("targetClass"), shape, dataModelIRI));
  }

  const next = RdfStore.createDefault();
  for (const quad of ownQuads(dataModel)) {
    if (!(quad.subject.equals(shape) && quad.predicate.equals(sh("deactivated")))) {
      next.addQuad(quad);
    }
  }
  for (const quad of added) next.addQuad(quad);
  next.addQuad(
    factory.quad(shape, sh("deactivated"), factory.literal("true", xsd("boolean")), dataModelIRI),
  );
  return { dataModel: commitEdit(dataModel, next), copy };
}
