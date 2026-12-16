import type { NamedNode, Quad_Subject } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { rdf, sh, st } from "@/helpers/namespaces.ts";
import { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import type { Widgets } from "@/widgets/types.ts";

// What a synthetic shape takes from where it is used: the data its widget reads ("Already in use"
// suggestions, labels) and the widgets and scoring rules to resolve its widget with.
export type SyntheticShapeContext = {
  dataGraph: RdfStore;
  scoresGraph: RdfStore;
  widgetRegistry: Widgets;
};

// A property shape of its own, in a shapes graph that holds only it - for a field that edits a
// term no shape in the shapes graph describes.
function syntheticShape(
  context: SyntheticShapeContext,
  focusNode: Quad_Subject,
  constraints: [NamedNode, NamedNode][],
): PropertyUIElement {
  const shapesGraph = RdfStore.createDefault();
  const shapeNode = factory.blankNode();
  for (const [predicate, object] of constraints) {
    shapesGraph.addQuad(factory.quad(shapeNode, predicate, object));
  }

  return new PropertyUIElement({
    shapesGraph,
    dataGraph: context.dataGraph,
    scoresGraph: context.scoresGraph,
    widgetRegistry: context.widgetRegistry,
    focusNode,
    propertyShapes: [shapeNode as unknown as NamedNode],
  });
}

// IRIEditor reads its constraints from the property shape it's given. This stands in for "a
// predicate IRI": st:iriType rdf:Property scopes LOV suggestions to properties. Its shapes graph
// holds only this shape, so "Already in use" comes from the dataGraph. `suggested`: predicates
// offered first, as st:suggestedValues.
export function syntheticPredicateShape(
  context: SyntheticShapeContext,
  suggested: NamedNode[] = [],
): PropertyUIElement {
  return syntheticShape(context, factory.blankNode(), [
    [sh("nodeKind"), sh("IRI")],
    [st("iriType"), rdf("Property")],
    ...suggested.map((predicate): [NamedNode, NamedNode] => [st("suggestedValues"), predicate]),
  ]);
}

// The kind of value a new property gets: an IRI (sh:IRI), or a literal of a datatype.
export type ValueType = { nodeKind: NamedNode } | { datatype: NamedNode };

// A value of `predicate` on `focusNode`, of `type` - so widget scoring has a datatype or node kind
// to go by, the same as for a property shape someone wrote.
export function syntheticValueShape(
  context: SyntheticShapeContext,
  focusNode: Quad_Subject,
  predicate: NamedNode | undefined,
  type: ValueType,
): PropertyUIElement {
  return syntheticShape(context, focusNode, [
    ...(predicate ? ([[sh("path"), predicate]] as [NamedNode, NamedNode][]) : []),
    "nodeKind" in type ? [sh("nodeKind"), type.nodeKind] : [sh("datatype"), type.datatype],
  ]);
}
