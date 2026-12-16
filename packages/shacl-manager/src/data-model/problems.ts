import type { Quad, Term } from "@rdfjs/types";
import { owl, rdf, rdfs, sh } from "@shapething/shacl-renderer";
import { appliesTo } from "./fromOntology.ts";
import type { DataModel } from "./loadDataModel.ts";
import { termKey, type Resource } from "./rdf.ts";
import { cached } from "./storeCache.ts";
import { vocabulariesOf } from "./vocabularies.ts";

// Something about a node of the data model's own graph that is probably a mistake: `message` is a
// message id, `term` what it is about (as $term).
export type Problem = { message: string; term?: Term };

export type Problems = Map<string, Problem[]>;

const classTypes = [owl("Class"), rdfs("Class")];
const propertyTypes = [
  rdf("Property"),
  owl("ObjectProperty"),
  owl("DatatypeProperty"),
  owl("AnnotationProperty"),
];
// What a shape page lists, each with a page of its own.
const members = [sh("property"), sh("sparql"), sh("rule")];

const targets = [
  sh("targetClass"),
  sh("targetNode"),
  sh("targetSubjectsOf"),
  sh("targetObjectsOf"),
  sh("target"),
];

// The problems of the data model's own nodes, by node (termKey). Only the own graph is checked: an
// import can't be fixed here. Whether a class or property is declared is only checked for an
// owl:Ontology, which is where they would be declared.
export function problems(dataModel: DataModel): Promise<Problems> {
  return cached(dataModel.store, "problems", async () => findProblems(dataModel));
}

export function findProblems(dataModel: DataModel): Problems {
  const { store, dataModelIRI } = dataModel;
  const { owl: checkDeclarations } = vocabulariesOf(dataModel);
  const result: Problems = new Map();
  const add = (node: Term, problem: Problem) => {
    const key = termKey(pageOf(node));
    result.set(key, [...(result.get(key) ?? []), problem]);
  };

  const typed = (term: Term, types: Term[]) =>
    types.some((type) => store.countQuads(term as Resource, rdf("type"), type, null) > 0);
  const described = (term: Term) => store.countQuads(term as Resource, null, null, null) > 0;
  const isClass = (term: Term) =>
    typed(term, classTypes) ||
    store.countQuads(term as Resource, rdfs("subClassOf"), null, null) > 0 ||
    store.countQuads(null, rdfs("subClassOf"), term, null) > 0;
  const isProperty = (term: Term) =>
    typed(term, propertyTypes) ||
    store.countQuads(term as Resource, rdfs("domain"), null, null) > 0 ||
    store.countQuads(term as Resource, rdfs("range"), null, null) > 0 ||
    store.countQuads(term as Resource, rdfs("subPropertyOf"), null, null) > 0;

  // A blank node without a page of its own, such as one in an sh:or list, shows its problems on
  // the node it is part of: the property shape, constraint, rule or shape that has a page.
  const pageOf = (node: Term): Term => {
    let current = node;
    for (let depth = 0; current.termType === "BlankNode" && depth < 20; depth++) {
      const owners = store.getQuads(null, null, current as Resource, null);
      if (owners.length !== 1 || members.some((member) => owners[0].predicate.equals(member))) {
        return current;
      }
      current = owners[0].subject;
    }
    return current;
  };

  const own = (predicate: Term) =>
    store.getQuads(null, predicate as Resource, null, dataModelIRI) as Quad[];

  for (const { subject, object } of own(sh("node"))) {
    if (object.termType === "NamedNode" && !described(object)) {
      add(subject, { message: "problem-node-undefined", term: object });
    }
  }
  for (const { subject, object } of own(sh("group"))) {
    if (object.termType === "NamedNode" && !typed(object, [sh("PropertyGroup")])) {
      add(subject, { message: "problem-group-undefined", term: object });
    }
  }
  if (checkDeclarations) {
    for (const predicate of [sh("class"), sh("targetClass")]) {
      for (const { subject, object } of own(predicate)) {
        if (object.termType === "NamedNode" && !isClass(object)) {
          add(subject, { message: "problem-class-undeclared", term: object });
        }
      }
    }
    for (const { subject, object } of own(sh("path"))) {
      if (object.termType !== "NamedNode") continue;
      if (!isProperty(object)) {
        add(subject, { message: "problem-path-undeclared", term: object });
        continue;
      }
      // A property of another class than the one its shape targets.
      for (const { subject: shape } of store.getQuads(null, sh("property"), subject)) {
        const classes: Term[] = store
          .getQuads(shape, sh("targetClass"))
          .map(({ object }) => object)
          .filter((cls) => cls.termType === "NamedNode");
        if (shape.termType === "NamedNode" && isClass(shape)) classes.push(shape);
        for (const cls of classes) {
          if (!appliesTo(dataModel, object, cls as Resource)) {
            add(subject, { message: "problem-path-not-of-class", term: cls });
          }
        }
      }
    }
  }

  // A property group no property shape is in.
  for (const { subject } of store.getQuads(null, rdf("type"), sh("PropertyGroup"), dataModelIRI)) {
    if (store.countQuads(null, sh("group"), subject, null) === 0) {
      add(subject, { message: "problem-group-unused" });
    }
  }

  // A node shape without a target that nothing refers to: it only applies where an application
  // names it.
  for (const { subject } of store.getQuads(null, rdf("type"), sh("NodeShape"), dataModelIRI)) {
    const targeted =
      targets.some((target) => store.countQuads(subject, target, null, null) > 0) ||
      isClass(subject);
    const referred = store.countQuads(null, null, subject, null) > 0;
    if (!targeted && !referred) add(subject, { message: "problem-shape-unused" });
  }

  return result;
}
