// What the address book needs of the contact shape, found by roles rather than by property: the
// folder's owner can change which property holds what (see the top of addressbook.shapething.com.ttl).

import type { NamedNode, Quad, Quad_Subject } from "@rdfjs/types";
import { rdf, sh, shui } from "@shapething/shacl-renderer";
import { DataFactory } from "rdf-data-factory";
import type { RdfStore } from "rdf-stores";

const factory = new DataFactory();

// The address book's own terms, for what neither SHACL nor SHACL-UI has a term for.
export const AB = "https://addressbook.shapething.com/";
export const ab = (name: string) => factory.namedNode(`${AB}${name}`);

export const PERSON = factory.namedNode("https://schema.org/Person");

// Property roles: shui:propertyRole on a property shape of a shape that targets schema:Person.
// The tags the list is filtered by and "Tag people" gives.
export const TAG_ROLE = ab("TagRole");
// What tells two people are the same person, besides their name (see duplicates.ts).
export const EMAIL_ROLE = ab("EmailRole");
export const TELEPHONE_ROLE = ab("TelephoneRole");

// Node shape classes: what a shape that targets schema:Person is for. A shape with none of them
// is shown and edited along with the others.
export const VIEW_SHAPE = ab("ViewShape");
export const FORM_SHAPE = ab("FormShape");
export const LIST_SHAPE = ab("ListShape");

/** The node shapes that target schema:Person. */
export const personShapes = (shapesGraph: RdfStore): Quad_Subject[] =>
  shapesGraph.getQuads(null, sh("targetClass"), PERSON).map(({ subject }) => subject);

export const isA = (shapesGraph: RdfStore, shape: Quad_Subject, type: NamedNode) =>
  shapesGraph.getQuads(shape, rdf("type"), type).length > 0;

/**
 * The paths of the person's properties with the role, by their sh:order: each property once, also
 * when more than one shape has it. Only paths that are one property, which is what can be read and
 * written as is.
 */
export function rolePaths(shapesGraph: RdfStore, role: NamedNode): NamedNode[] {
  const paths = new Map<string, { path: NamedNode; order: number }>();
  for (const shape of personShapes(shapesGraph)) {
    for (const { object: property } of shapesGraph.getQuads(shape, sh("property"))) {
      if (shapesGraph.getQuads(property, shui("propertyRole"), role).length === 0) continue;
      const path = shapesGraph.getQuads(property, sh("path"))[0]?.object;
      if (path?.termType !== "NamedNode") continue;
      const order = Number(shapesGraph.getQuads(property, sh("order"))[0]?.object.value);
      const known = paths.get(path.value);
      const own = Number.isNaN(order) ? Infinity : order;
      if (!known || own < known.order) paths.set(path.value, { path, order: own });
    }
  }
  return [...paths.values()].sort((a, b) => a.order - b.order).map(({ path }) => path);
}

/**
 * The person's name as the list shows it: the values of their shui:LabelRole properties, by their
 * sh:order. What a new person's file is named after.
 */
export function labelIn(shapesGraph: RdfStore, quads: Quad[], person: NamedNode): string {
  return rolePaths(shapesGraph, shui("LabelRole"))
    .map(
      (path) =>
        quads.find(
          ({ subject, predicate, object }) =>
            subject.equals(person) && predicate.equals(path) && object.termType === "Literal",
        )?.object.value,
    )
    .filter(Boolean)
    .join(" ");
}
