import type { NamedNode, Term } from "@rdfjs/types";
import { select } from "@shapething/shacl-renderer";
import type { DataModel } from "../../data-model/loadDataModel.ts";
import { factory, termKey, type Resource } from "../../data-model/rdf.ts";
import { rdfListItems, unionMembers } from "../../data-model/rdfList.ts";
import { cached } from "../../data-model/storeCache.ts";
import graphRelationsQuery from "./queries/graphRelations.rq";

// A property of a class (by its rdfs:domain) or of a shape (by its sh:property), with what its
// values are: a class or shape (target), a datatype, or neither when nothing says.
export type Relation = {
  subject: Resource;
  property: NamedNode;
  target?: Resource;
  datatype?: NamedNode;
};

const XSD = "http://www.w3.org/2001/XMLSchema#";
const literalTypes = new Set([
  "http://www.w3.org/2000/01/rdf-schema#Literal",
  "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
  "http://www.w3.org/1999/02/22-rdf-syntax-ns#HTML",
  "http://www.w3.org/1999/02/22-rdf-syntax-ns#XMLLiteral",
  "http://www.w3.org/1999/02/22-rdf-syntax-ns#JSON",
  "http://schema.org/Text",
  "https://schema.org/Text",
  "http://schema.org/Boolean",
  "https://schema.org/Boolean",
  "http://schema.org/Number",
  "https://schema.org/Number",
  "http://schema.org/Integer",
  "https://schema.org/Integer",
  "http://schema.org/Float",
  "https://schema.org/Float",
  "http://schema.org/Date",
  "https://schema.org/Date",
  "http://schema.org/DateTime",
  "https://schema.org/DateTime",
  "http://schema.org/Time",
  "https://schema.org/Time",
  "http://schema.org/URL",
  "https://schema.org/URL",
]);

// Whether a range is a kind of literal, not a class of resources.
export const isLiteralType = (term: Resource): term is NamedNode =>
  term.termType === "NamedNode" && (term.value.startsWith(XSD) || literalTypes.has(term.value));

type Row = {
  property: NamedNode;
  domain?: Resource;
  includedDomain?: Resource;
  range?: Resource;
  includedRange?: Resource;
  shape?: Resource;
  target?: Resource;
  datatype?: NamedNode;
};

// Joins the query's rows: each property's domains with its ranges (schema.org's *Includes only
// where rdfs says nothing), and each shape's property shapes as they are.
export function relationsFromRows(
  rows: Row[],
  // The classes a domain or range stands for: a union's members, or else the term itself.
  members: (term: Resource) => Resource[] = (term) => [term],
): Relation[] {
  type Sides = Record<"domain" | "includedDomain" | "range" | "includedRange", Resource[]>;
  const byProperty = new Map<string, { property: NamedNode } & Sides>();
  const relations: Relation[] = [];
  for (const row of rows) {
    if (row.shape) {
      relations.push({
        subject: row.shape,
        property: row.property,
        ...(row.target && { target: row.target }),
        ...(row.datatype && { datatype: row.datatype }),
      });
      continue;
    }
    const key = termKey(row.property);
    let sides = byProperty.get(key);
    if (!sides) {
      sides = {
        property: row.property,
        domain: [],
        includedDomain: [],
        range: [],
        includedRange: [],
      };
      byProperty.set(key, sides);
    }
    for (const side of ["domain", "includedDomain", "range", "includedRange"] as const) {
      const value = row[side];
      if (value && !sides[side].some((known) => known.equals(value))) sides[side].push(value);
    }
  }
  for (const { property, domain, includedDomain, range, includedRange } of byProperty.values()) {
    const domains = (domain.length ? domain : includedDomain).flatMap(members);
    const ranges = (range.length ? range : includedRange).flatMap(members);
    for (const subject of domains) {
      if (!ranges.length) relations.push({ subject, property });
      for (const value of ranges) {
        relations.push(
          isLiteralType(value)
            ? { subject, property, datatype: value }
            : { subject, property, target: value },
        );
      }
    }
  }
  return relations;
}

export const graphRelations = (dataModel: DataModel): Promise<Relation[]> =>
  cached(dataModel.store, "graphRelations", async () =>
    relationsFromRows(
      (await select(graphRelationsQuery, dataModel.store, {
        dataModel: dataModel.dataModelIRI,
      })) as Row[],
      // `[ owl:unionOf ( A B ) ]` as domain or range: drawn from or to A and B themselves.
      (term) => {
        const members = unionMembers(dataModel.store, term);
        return members.length ? members : [term];
      },
    ),
  );

// A class an anonymous class is made of: `[ owl:unionOf ( A B ) ]` has A and B, so has
// `[ owl:intersectionOf ( A B ) ]`, and `[ owl:complementOf A ]` has A.
export type Operand = { expression: Resource; operand: Resource };

const OWL = "http://www.w3.org/2002/07/owl#";

export const graphOperands = ({ store }: DataModel): Operand[] => {
  const operands: Operand[] = [];
  const push = (expression: Term, operand: Term) => {
    if (expression.termType !== "BlankNode") return;
    if (operand.termType !== "NamedNode" && operand.termType !== "BlankNode") return;
    operands.push({ expression, operand });
  };
  for (const connective of ["unionOf", "intersectionOf"]) {
    for (const quad of store.getQuads(null, factory.namedNode(`${OWL}${connective}`))) {
      for (const item of rdfListItems(store, quad.object)) push(quad.subject, item);
    }
  }
  for (const quad of store.getQuads(null, factory.namedNode(`${OWL}complementOf`))) {
    push(quad.subject, quad.object);
  }
  return operands;
};

// rdfs:subClassOf an anonymous class, such as `skosxl:Label rdfs:subClassOf [ a owl:Restriction ;
// owl:onProperty skosxl:literalForm ; owl:cardinality 1 ]`: the sidebar lists those flat, so the
// graph draws these lines from the data.
export const graphAnonymousSuperClasses = ({ store }: DataModel) =>
  store
    .getQuads(null, factory.namedNode("http://www.w3.org/2000/01/rdf-schema#subClassOf"))
    .flatMap(({ subject, object }) =>
      object.termType === "BlankNode" &&
      (subject.termType === "NamedNode" || subject.termType === "BlankNode")
        ? [{ subClass: subject, superClass: object }]
        : [],
    );

const SH = "http://www.w3.org/ns/shacl#";

// sh:targetSubjectsOf and sh:targetObjectsOf: a shape for the nodes on either end of a property.
const RDFS = "http://www.w3.org/2000/01/rdf-schema#";
const subPropertyOf = factory.namedNode(`${RDFS}subPropertyOf`);

// The classes a property's rdfs:domain or rdfs:range says, a union's members included; from the
// nearest super-property that says one when the property doesn't (skos:broader's are on
// skos:semanticRelation).
function impliedClasses(store: DataModel["store"], property: NamedNode, side: "domain" | "range") {
  const objects = (subject: NamedNode, predicate: NamedNode): Term[] =>
    store.getQuads(subject, predicate).map((quad) => quad.object);
  const predicate = factory.namedNode(`${RDFS}${side}`);
  const seen = new Set<string>();
  let level: NamedNode[] = [property];
  while (level.length) {
    const classes = level.flatMap((p) =>
      objects(p, predicate).flatMap((cls) => {
        const members = unionMembers(store, cls);
        return (members.length ? members : [cls]).filter(
          (term): term is NamedNode => term.termType === "NamedNode",
        );
      }),
    );
    if (classes.length) return classes;
    for (const p of level) seen.add(termKey(p));
    level = level
      .flatMap((p) => objects(p, subPropertyOf))
      .filter((p): p is NamedNode => p.termType === "NamedNode" && !seen.has(termKey(p)));
  }
  return [];
}

// sh:targetSubjectsOf and sh:targetObjectsOf, each to the class it implies: the subjects of a
// property are its domain, its objects its range. A property that says neither gives nothing.
export const graphPropertyTargets = ({ store }: DataModel) =>
  (["subjects", "objects"] as const).flatMap((side) =>
    store
      .getQuads(
        null,
        factory.namedNode(`${SH}target${side === "subjects" ? "Subjects" : "Objects"}Of`),
      )
      .flatMap(({ subject, object }) =>
        object.termType === "NamedNode" &&
        (subject.termType === "NamedNode" || subject.termType === "BlankNode")
          ? impliedClasses(store, object, side === "subjects" ? "domain" : "range").map((cls) => ({
              shape: subject as Resource,
              cls,
              property: object,
              side,
            }))
          : [],
      ),
  );
