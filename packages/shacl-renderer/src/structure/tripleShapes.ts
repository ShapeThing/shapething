import type { NamedNode, Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { rdf, sh, shui, st, xsd } from "@/helpers/namespaces.ts";
import { shapesTargetingNode } from "@/resolution/targets.ts";
import { toSparql } from "@/structure/paths/toSparql.ts";
import { groupShapesByPath, walkShapeComposition } from "@/structure/shapeComposition.ts";

/**
 * The shapes graph triples mode shows its objects by: a copy of the renderer's own, to which a
 * bare property shape is added for each kind of triple none of its shapes covers.
 */
export type TripleShapes = { shapesGraph: RdfStore; bare: Map<string, NamedNode> };

const copies = new WeakMap<RdfStore, TripleShapes>();

export function tripleShapesOf(source: RdfStore): TripleShapes {
  let shapes = copies.get(source);
  if (!shapes) {
    const shapesGraph = RdfStore.createDefault();
    for (const quad of source.getQuads()) shapesGraph.addQuad(quad);
    copies.set(source, (shapes = { shapesGraph, bare: new Map() }));
  }
  return shapes;
}

function bareShape(
  { shapesGraph, bare }: TripleShapes,
  key: string,
  constraints: (shape: Quad_Subject) => [NamedNode, Quad_Object][],
): NamedNode {
  let shape = bare.get(key);
  if (!shape) {
    // Never written anywhere: the graph is triples mode's own.
    shape = st(`TripleShape-${bare.size}`);
    for (const [predicate, object] of constraints(shape)) {
      shapesGraph.addQuad(factory.quad(shape, predicate, object));
    }
    bare.set(key, shape);
  }
  return shape;
}

/** The property shapes for `predicate` in the shapes that target `subject`; none is an empty list. */
export function declaredShapes(
  { shapesGraph }: TripleShapes,
  subject: Quad_Subject,
  predicate: NamedNode,
  dataGraph: RdfStore,
): NamedNode[] {
  const { propertyShapes } = walkShapeComposition(
    shapesGraph,
    shapesTargetingNode(subject, shapesGraph, dataGraph),
  );
  const path = toSparql({ type: "predicate", predicate });
  return groupShapesByPath(shapesGraph, propertyShapes).get(path)?.shapes ?? [];
}

const iriConstraints: [NamedNode, Quad_Object][] = [
  [sh("nodeKind"), sh("IRI")],
  [shui("editor"), shui("IRIEditor")],
];

/** A property shape for `predicate` that says no more than what `value` is, so it can stay that. */
export function shapeByValue(shapes: TripleShapes, predicate: NamedNode, value: Term): NamedNode {
  const datatype = value.termType === "Literal" ? value.datatype : undefined;
  return bareShape(shapes, `${predicate.value} ${datatype?.value ?? value.termType}`, () => [
    [sh("path"), predicate],
    ...(datatype
      ? ([
          [sh("nodeKind"), sh("Literal")],
          [sh("datatype"), datatype],
        ] satisfies [NamedNode, Quad_Object][])
      : value.termType === "NamedNode"
        ? iriConstraints
        : []),
  ]);
}

/** The shape a new triple's subject and predicate are filled in by: an IRI. */
export const iriShape = (shapes: TripleShapes): NamedNode =>
  bareShape(shapes, "iri", () => [[sh("path"), st("term")], ...iriConstraints]);

// What a new value can be, to choose from.
const kinds: { en: string; nl: string; constraint: [NamedNode, NamedNode] }[] = [
  { en: "Text", nl: "Tekst", constraint: [sh("datatype"), xsd("string")] },
  {
    en: "Text in a language",
    nl: "Tekst in een taal",
    constraint: [sh("datatype"), rdf("langString")],
  },
  { en: "Link", nl: "Link", constraint: [sh("nodeKind"), sh("IRI")] },
  { en: "Number", nl: "Getal", constraint: [sh("datatype"), xsd("decimal")] },
  { en: "Date", nl: "Datum", constraint: [sh("datatype"), xsd("date")] },
  { en: "Yes or no", nl: "Ja of nee", constraint: [sh("datatype"), xsd("boolean")] },
];

/** The shape a new triple's object is filled in by when no shape says what it is: any kind of value. */
export const anyValueShape = (shapes: TripleShapes, predicate: NamedNode): NamedNode =>
  bareShape(shapes, `any ${predicate.value}`, (shape) => {
    const { shapesGraph } = shapes;
    let list: NamedNode = rdf("nil");
    for (const [index, { en, nl, constraint }] of [...kinds.entries()].reverse()) {
      const branch = factory.namedNode(`${shape.value}-${index}`);
      const cell = factory.namedNode(`${shape.value}-list-${index}`);
      for (const [predicate, object] of [
        constraint,
        [sh("name"), factory.literal(en, "en")],
        [sh("name"), factory.literal(nl, "nl")],
      ] as [NamedNode, Quad_Object][]) {
        shapesGraph.addQuad(factory.quad(branch, predicate, object));
      }
      shapesGraph.addQuad(factory.quad(cell, rdf("first"), branch));
      shapesGraph.addQuad(factory.quad(cell, rdf("rest"), list));
      list = cell;
    }
    return [
      [sh("path"), predicate],
      [sh("or"), list],
      [st("logicalBranchSwitching"), factory.literal("true", xsd("boolean"))],
    ];
  });
