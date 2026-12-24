import type { NamedNode, Quad, Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import { localName, owl, rdf, rdfs, sh, xsd } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { classShapes } from "../owl/classShapes.ts";
import { superClasses } from "../owl/superClasses.ts";
import { commitEdit, isDeactivated, isOwn, ownQuads } from "./editGraphs.ts";
import type { DataModel } from "./loadDataModel.ts";
import { factory, termKey, type Resource } from "./rdf.ts";
import { rdfListItems } from "./rdfList.ts";
import { freeIri } from "./specialise.ts";
import { domainIncludes, rangeIncludes, schemaDatatypes } from "./vocabularyConventions.ts";

// Shapes made from what the ontology says: a node shape for a class, and property shapes for its
// properties, constrained as far as the ontology constrains them. What a data model's application
// profile already covers of a class, for the Knowledge perspective to show.

const XSD = xsd("").value;
const literalTypes = [rdf("langString"), rdf("HTML"), rdf("XMLLiteral"), rdf("JSON")];
const anything = [owl("Thing"), rdfs("Resource")];
const rangeIncludePredicates = rangeIncludes.map((iri) => factory.namedNode(iri));
const domainIncludePredicates = domainIncludes.map((iri) => factory.namedNode(iri));

// The data model's own node shape for the class: one with sh:targetClass `cls` in its own graph, or
// the class itself when the own graph makes it a node shape. Not a deactivated one. The first by
// IRI, so the choice is stable.
export function profileShape(dataModel: DataModel, cls: Resource): NamedNode | undefined {
  const { store, dataModelIRI } = dataModel;
  const candidates = store
    .getQuads(null, sh("targetClass"), cls, dataModelIRI)
    .map(({ subject }) => subject)
    .filter((subject): subject is NamedNode => subject.termType === "NamedNode")
    .sort((a, b) => a.value.localeCompare(b.value));
  if (
    cls.termType === "NamedNode" &&
    store.countQuads(cls, rdf("type"), sh("NodeShape"), dataModelIRI)
  ) {
    candidates.unshift(cls);
  }
  return candidates.find((shape) => !isDeactivated(dataModel, shape));
}

// Whether a shape that isn't deactivated targets the class: through sh:targetClass, or by being the
// class itself, from the data model or an import.
export function hasShape(dataModel: DataModel, cls: Resource): boolean {
  const { store } = dataModel;
  const shapes = store.getQuads(null, sh("targetClass"), cls).map(({ subject }) => subject);
  if (store.countQuads(cls, rdf("type"), sh("NodeShape"), null)) shapes.push(cls);
  return shapes.some((shape) => !isDeactivated(dataModel, shape as Resource));
}

// The data model with a new node shape in its own graph that targets `cls`, named after it, with a
// property shape for each of `properties` (see propertyShapeQuads).
export function createClassShape(
  dataModel: DataModel,
  cls: Resource,
  properties: NamedNode[] = [],
): { dataModel: DataModel; shape: NamedNode } {
  const taken = new Set<string>();
  const shape = freeIri(dataModel, `${localName(cls) || "class"}Shape`, taken);
  const quads = [
    factory.quad(shape, rdf("type"), sh("NodeShape")),
    factory.quad(shape, sh("targetClass"), cls),
    ...properties.flatMap(
      (property) => propertyShapeQuads(dataModel, cls, shape, property, taken).quads,
    ),
  ];
  return { dataModel: withQuads(dataModel, quads), shape };
}

// The data model with a property shape for `property` on the data model's own shape for `cls`,
// made first when there is none (see profileShape).
export function addPropertyToProfile(
  dataModel: DataModel,
  cls: Resource,
  property: NamedNode,
): { dataModel: DataModel; shape: NamedNode; propertyShape: NamedNode } {
  let shape = profileShape(dataModel, cls);
  let next = dataModel;
  if (!shape) ({ dataModel: next, shape } = createClassShape(dataModel, cls));
  const { propertyShape, quads } = propertyShapeQuads(next, cls, shape, property);
  return { dataModel: withQuads(next, quads), shape, propertyShape };
}

// A new property shape for `property` on `shape`, named after both, that says what the ontology
// says about the property (see propertyConstraints). `taken`: IRIs given out but not in the data
// model yet, as two properties can share a local name.
function propertyShapeQuads(
  dataModel: DataModel,
  cls: Resource,
  shape: NamedNode,
  property: NamedNode,
  taken?: Set<string>,
): { propertyShape: NamedNode; quads: Quad[] } {
  const propertyShape = freeIri(
    dataModel,
    `${localName(shape) || "shape"}-${localName(property) || "property"}`,
    taken,
  );
  const quads = [
    factory.quad(shape, sh("property"), propertyShape),
    factory.quad(propertyShape, rdf("type"), sh("PropertyShape")),
    factory.quad(propertyShape, sh("path"), property),
    ...propertyConstraints(dataModel.store, cls, property, propertyShape),
  ];
  return { propertyShape, quads };
}

function withQuads(dataModel: DataModel, quads: Quad[]): DataModel {
  const next = RdfStore.createDefault();
  for (const quad of ownQuads(dataModel)) next.addQuad(quad);
  for (const quad of quads) {
    next.addQuad(factory.quad(quad.subject, quad.predicate, quad.object, dataModel.dataModelIRI));
  }
  return commitEdit(dataModel, next);
}

// A shape and one of its property shapes.
export type Constraint = { shape: Quad_Subject; propertyShape: Quad_Subject };

// The property shapes with `property` as their sh:path on the shapes an instance of `cls` is
// validated against (classShapes: the class's and its superclasses'), imported ones too. Not the
// deactivated ones.
export function constrainingShapes(
  dataModel: DataModel,
  cls: Resource,
  property: Resource,
): Constraint[] {
  return profileIndex(dataModel, cls).get(termKey(property)) ?? [];
}

// Per data model and class: the property shapes of its shapes, by their sh:path (a predicate path
// only). A property's row in a long list asks this for every row.
const profileCache = new WeakMap<RdfStore, Map<string, Map<string, Constraint[]>>>();

export function profileIndex(dataModel: DataModel, cls: Resource): Map<string, Constraint[]> {
  let byClass = profileCache.get(dataModel.store);
  if (!byClass) profileCache.set(dataModel.store, (byClass = new Map()));
  let index = byClass.get(termKey(cls));
  if (index) return index;
  index = new Map();
  const { store } = dataModel;
  for (const shape of classShapes(store, cls)) {
    if (isDeactivated(dataModel, shape as Resource)) continue;
    for (const { object: propertyShape } of store.getQuads(shape, sh("property"))) {
      if (propertyShape.termType !== "NamedNode" && propertyShape.termType !== "BlankNode")
        continue;
      if (isDeactivated(dataModel, propertyShape)) continue;
      for (const { object: path } of store.getQuads(propertyShape, sh("path"))) {
        if (path.termType !== "NamedNode") continue;
        const list = index.get(termKey(path)) ?? [];
        if (!list.some((known) => known.propertyShape.equals(propertyShape))) {
          list.push({ shape, propertyShape });
        }
        index.set(termKey(path), list);
      }
    }
  }
  byClass.set(termKey(cls), index);
  return index;
}

// Whether the shape is in the data model's own graph, for the origin of its page.
export const shapeOrigin = (dataModel: DataModel, shape: Quad_Subject) =>
  isOwn(dataModel, shape as Resource) ? "managed" : "imported";

// The constraints of a property shape for `property` on a shape for `cls`, as triples about `node`:
// - sh:datatype or sh:class from the property's rdfs:range (or a super-property's), each one, as
//   RDFS takes them together; schema.org's rangeIncludes as one of them (sh:or); a union as sh:or;
// - otherwise sh:nodeKind from owl:DatatypeProperty or owl:ObjectProperty;
// - sh:maxCount 1 from owl:FunctionalProperty;
// - from the OWL restrictions on `cls` and its superclasses: counts from owl:cardinality,
//   owl:minCardinality and owl:maxCardinality, sh:class or sh:datatype from owl:allValuesFrom,
//   sh:hasValue from owl:hasValue, and one sh:qualifiedValueShape from owl:someValuesFrom or a
//   qualified cardinality.
export function propertyConstraints(
  store: RdfStore,
  cls: Resource,
  property: NamedNode,
  node: Quad_Subject,
): Quad[] {
  const quads: Quad[] = [];
  const add = (subject: Quad_Subject, predicate: NamedNode, object: Quad_Object) =>
    quads.push(factory.quad(subject, predicate, object));
  // A value constraint on a new blank node, for sh:or and sh:qualifiedValueShape.
  const shapeOf = (term: Term): Quad_Subject | undefined => {
    const blank = factory.blankNode();
    return valueConstraint(store, term, blank, add) ? blank : undefined;
  };

  const ranges = rangesOf(store, property);
  let typed = false;
  for (const range of ranges) {
    if (valueConstraint(store, range, node, add)) typed = true;
  }
  if (ranges.length === 0) {
    const included = store
      .getQuads(property, null, null)
      .filter(({ predicate }) => rangeIncludePredicates.some((iri) => iri.equals(predicate)))
      .map(({ object }) => object);
    if (included.length === 1) typed = valueConstraint(store, included[0], node, add);
    if (included.length > 1) typed = orOf(included, node, shapeOf, add);
  }
  if (!typed) {
    if (store.countQuads(property, rdf("type"), owl("DatatypeProperty"), null)) {
      add(node, sh("nodeKind"), sh("Literal"));
    } else if (store.countQuads(property, rdf("type"), owl("ObjectProperty"), null)) {
      add(node, sh("nodeKind"), sh("BlankNodeOrIRI"));
    }
  }

  let min: number | undefined;
  let max = store.countQuads(property, rdf("type"), owl("FunctionalProperty"), null)
    ? 1
    : undefined;
  const atLeast = (n: number) => (min = Math.max(min ?? 0, n));
  const atMost = (n: number) => (max = Math.min(max ?? n, n));
  let qualified = false;
  const qualify = (filler: Term, qualifiedMin?: number, qualifiedMax?: number) => {
    // An unqualified one in disguise: anything at all.
    if (anything.some((term) => term.equals(filler))) {
      if (qualifiedMin !== undefined) atLeast(qualifiedMin);
      if (qualifiedMax !== undefined) atMost(qualifiedMax);
      return;
    }
    // SHACL counts one qualified value shape per property shape.
    if (qualified) return;
    const shape = shapeOf(filler);
    if (!shape) return;
    qualified = true;
    add(node, sh("qualifiedValueShape"), shape);
    if (qualifiedMin !== undefined) add(node, sh("qualifiedMinCount"), integer(qualifiedMin));
    if (qualifiedMax !== undefined) add(node, sh("qualifiedMaxCount"), integer(qualifiedMax));
  };

  for (const restriction of restrictionsOn(store, cls, property)) {
    const value = (name: string) => store.getQuads(restriction, owl(name))[0]?.object;
    const count = (name: string) => {
      const term = value(name);
      const number = term && Number(term.value);
      return number !== undefined && Number.isInteger(number) && number >= 0 ? number : undefined;
    };
    const filler = value("onClass") ?? value("onDataRange");
    const exactly = count("cardinality") ?? count("qualifiedCardinality");
    const minimum = count("minCardinality") ?? count("minQualifiedCardinality");
    const maximum = count("maxCardinality") ?? count("maxQualifiedCardinality");
    if (filler && (exactly ?? minimum ?? maximum) !== undefined) {
      qualify(filler, exactly ?? minimum, exactly ?? maximum);
    } else {
      if (exactly !== undefined) {
        atLeast(exactly);
        atMost(exactly);
      }
      if (minimum !== undefined) atLeast(minimum);
      if (maximum !== undefined) atMost(maximum);
    }
    const all = value("allValuesFrom");
    if (all) valueConstraint(store, all, node, add);
    const some = value("someValuesFrom");
    if (some) qualify(some, 1);
    const has = value("hasValue");
    if (has) add(node, sh("hasValue"), has as Quad_Object);
  }
  if (min) add(node, sh("minCount"), integer(min));
  if (max !== undefined) add(node, sh("maxCount"), integer(max));
  return quads;
}

const integer = (n: number) => factory.literal(String(n), xsd("integer"));

// The property's rdfs:range, or else the nearest super-property's.
function rangesOf(store: RdfStore, property: NamedNode): Term[] {
  const seen = new Set<string>();
  let level: Term[] = [property];
  while (level.length > 0) {
    const ranges = level.flatMap((term) =>
      store.getQuads(term as Quad_Subject, rdfs("range")).map(({ object }) => object),
    );
    if (ranges.length > 0) return dedupe(ranges);
    level = level
      .flatMap((term) => store.getQuads(term as Quad_Subject, rdfs("subPropertyOf")))
      .map(({ object }) => object)
      .filter((term) => !seen.has(termKey(term)) && seen.add(termKey(term)));
  }
  return [];
}

const dedupe = (terms: Term[]) =>
  terms.filter((term, index) => terms.findIndex((other) => other.equals(term)) === index);

const isDatatype = (store: RdfStore, term: Term) =>
  term.termType === "NamedNode" &&
  (term.value.startsWith(XSD) ||
    literalTypes.some((type) => type.equals(term)) ||
    store.countQuads(term, rdf("type"), rdfs("Datatype"), null) > 0);

// sh:datatype for a datatype, sh:nodeKind sh:Literal for rdfs:Literal and schema.org's datatypes,
// sh:class for a class, sh:or for a union whose members each say something. Nothing for owl:Thing,
// rdfs:Resource, or a class expression it doesn't know. Whether anything was added.
function valueConstraint(
  store: RdfStore,
  term: Term,
  node: Quad_Subject,
  add: (subject: Quad_Subject, predicate: NamedNode, object: Quad_Object) => void,
): boolean {
  if (term.termType === "NamedNode") {
    if (anything.some((type) => type.equals(term))) return false;
    if (term.equals(rdfs("Literal")) || schemaDatatypes.includes(term.value)) {
      add(node, sh("nodeKind"), sh("Literal"));
    } else if (isDatatype(store, term)) {
      add(node, sh("datatype"), term);
    } else {
      add(node, sh("class"), term);
    }
    return true;
  }
  if (term.termType !== "BlankNode") return false;
  const union = store.getQuads(term, owl("unionOf"))[0]?.object;
  if (!union) return false;
  return orOf(
    rdfListItems(store, union),
    node,
    (member) => {
      const blank = factory.blankNode();
      return valueConstraint(store, member, blank, add) ? blank : undefined;
    },
    add,
  );
}

// sh:or ( … ) of a shape per member; nothing when a member has none: the or would say too little.
function orOf(
  members: Term[],
  node: Quad_Subject,
  shapeOf: (term: Term) => Quad_Subject | undefined,
  add: (subject: Quad_Subject, predicate: NamedNode, object: Quad_Object) => void,
): boolean {
  const shapes = members.map(shapeOf);
  if (shapes.length === 0 || shapes.some((shape) => !shape)) return false;
  let list: Quad_Object = rdf("nil");
  for (const shape of [...shapes].reverse()) {
    const cell = factory.blankNode();
    add(cell, rdf("first"), shape as Quad_Object);
    add(cell, rdf("rest"), list);
    list = cell;
  }
  add(node, sh("or"), list);
  return true;
}

// The OWL restrictions on `property` that `cls` or a superclass is a subclass of or equivalent to,
// also inside an owl:intersectionOf.
function restrictionsOn(store: RdfStore, cls: Resource, property: NamedNode): Quad_Subject[] {
  const found: Quad_Subject[] = [];
  const visit = (term: Term, seen: Set<string>) => {
    if (term.termType !== "BlankNode" || seen.has(termKey(term))) return;
    seen.add(termKey(term));
    if (store.countQuads(term, owl("onProperty"), property, null)) found.push(term);
    for (const { object } of store.getQuads(term, owl("intersectionOf"))) {
      for (const item of rdfListItems(store, object)) visit(item, seen);
    }
  };
  for (const owner of [cls, ...superClasses(store, cls)]) {
    for (const predicate of [rdfs("subClassOf"), owl("equivalentClass")]) {
      for (const { object } of store.getQuads(owner, predicate)) visit(object, new Set());
    }
  }
  return found;
}

// The classes a property is about, as the Properties tab lists it (propertyIndex.ts): its
// rdfs:domain, a union's members too, or else an imported schema:domainIncludes, or else the
// nearest super-property's. Empty for a property about anything.
export function domainsOf({ store, dataModelIRI }: DataModel, property: NamedNode): Term[] {
  const seen = new Set<string>();
  let level: Term[] = [property];
  while (level.length > 0) {
    const domains = level.flatMap((term) => {
      const declared = store
        .getQuads(term as Quad_Subject, rdfs("domain"))
        .map(({ object }) => object);
      const included = store
        .getQuads(term as Quad_Subject, null, null)
        .filter(
          ({ predicate, graph }) =>
            !graph.equals(dataModelIRI) &&
            domainIncludePredicates.some((iri) => iri.equals(predicate)),
        )
        .map(({ object }) => object);
      return (declared.length > 0 ? declared : included).flatMap((domain) => {
        const union = store.getQuads(domain as Quad_Subject, owl("unionOf"))[0]?.object;
        return union ? rdfListItems(store, union) : [domain];
      });
    });
    if (domains.length > 0) {
      return anything.some((type) => domains.some((domain) => domain.equals(type)))
        ? []
        : dedupe(domains);
    }
    level = level
      .flatMap((term) => store.getQuads(term as Quad_Subject, rdfs("subPropertyOf")))
      .map(({ object }) => object)
      .filter((term) => !seen.has(termKey(term)) && seen.add(termKey(term)));
  }
  return [];
}

// Whether the property is one of the class's: about anything, or about the class or a superclass.
export function appliesTo(dataModel: DataModel, property: NamedNode, cls: Resource): boolean {
  const domains = domainsOf(dataModel, property);
  if (domains.length === 0) return true;
  const classes = [cls, ...superClasses(dataModel.store, cls)];
  return domains.some((domain) => classes.some((known) => known.equals(domain)));
}
