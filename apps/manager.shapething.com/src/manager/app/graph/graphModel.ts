import type { NamedNode } from "@rdfjs/types";
import { termKey, type Resource } from "../../data-model/rdf.ts";
import type { TreeNode } from "../../data-model/tree.ts";
import type { Operand, Relation } from "./graphRelations.ts";

// A property listed inside a node's box: every property of a class or shape, with what its values
// are. One to another box is also drawn as a line, without its name.
export type Attribute = { property: NamedNode; target?: Resource; datatype?: NamedNode };

export type GraphNode = {
  key: string;
  // The node as the tree has it, for its kind, origin, link and mark.
  node: TreeNode;
  attributes: Attribute[];
};

// One line per pair of nodes and kind: all properties from one to the other, and those back, share
// it (forward from `from`, backward from `to`).
export type GraphEdge = {
  key: string;
  from: string;
  to: string;
  // operand: an anonymous class's union, intersection or complement, from it to each class in it.
  // targetSubjectsOf, targetObjectsOf, targetSubjectsAndObjectsOf: a shape to the class its
  // sh:targetSubjectsOf / sh:targetObjectsOf imply (the properties' domain or range); `forward`
  // holds those properties.
  // link: between two things a query finds (visualisations/Network).
  // imports, importsElsewhere, shapesLink, uses, usesImported: between the graphs of a dataset (DependencyGraph).
  kind:
    | "subClassOf"
    | "targetClass"
    | "property"
    | "operand"
    | "targetSubjectsOf"
    | "targetObjectsOf"
    | "targetSubjectsAndObjectsOf"
    | "imports"
    | "importsElsewhere"
    | "shapesLink"
    | "uses"
    | "usesImported"
    | "link";
  forward: NamedNode[];
  backward: NamedNode[];
};

export type GraphModel = { nodes: GraphNode[]; edges: GraphEdge[] };

// What the graph draws besides the trees and the properties, see graphRelations.ts.
export type GraphExtras = {
  operands?: Operand[];
  // rdfs:subClassOf to an anonymous class, e.g. a restriction: the trees don't nest under those.
  anonymousSuperClasses?: { subClass: Resource; superClass: Resource }[];
  // sh:targetSubjectsOf and sh:targetObjectsOf, each with the class it implies (`cls`).
  propertyTargets?: {
    shape: Resource;
    cls: Resource;
    property: NamedNode;
    side: "subjects" | "objects";
  }[];
};

const pushUnique = (list: NamedNode[], property: NamedNode) => {
  if (!list.some((known) => known.equals(property))) list.push(property);
};

// The graph of what the sidebar's (filtered) trees show: every class and shape once, the trees'
// nesting as subClassOf and targetClass lines, every property in its box, and those between two
// boxes also as one bundled line. Property groups aren't part of it.
export function buildGraphModel(
  trees: TreeNode[][],
  relations: Relation[],
  { operands = [], anonymousSuperClasses = [], propertyTargets = [] }: GraphExtras = {},
): GraphModel {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();

  const addEdge = (from: string, to: string, kind: Exclude<GraphEdge["kind"], "property">) => {
    const key = `${kind} ${from} ${to}`;
    if (!edges.has(key)) edges.set(key, { key, from, to, kind, forward: [], backward: [] });
  };

  const walk = (list: TreeNode[], parent?: TreeNode) => {
    for (const node of list) {
      const key = termKey(node.term);
      const known = nodes.get(key);
      // Context in one place and a match in another is a match.
      if (!known) nodes.set(key, { key, node, attributes: [] });
      else if (known.node.context && !node.context) known.node = { ...known.node, context: false };
      if (parent) {
        const parentKey = termKey(parent.term);
        if (node.kind === "shape") addEdge(key, parentKey, "targetClass");
        else addEdge(key, parentKey, "subClassOf");
      }
      walk(node.children, node);
    }
  };
  for (const tree of trees) walk(tree);

  // One line per shape and implied class, naming the properties; a shape that targets both their
  // subjects and their objects says so on one.
  const implied = new Map<
    string,
    { from: string; to: string; sides: Set<string>; properties: NamedNode[] }
  >();
  for (const { shape, cls, property, side } of propertyTargets) {
    const from = termKey(shape);
    const to = termKey(cls);
    if (!nodes.has(from) || !nodes.has(to)) continue;
    const pair = `${from} ${to}`;
    const known = implied.get(pair) ?? { from, to, sides: new Set<string>(), properties: [] };
    known.sides.add(side);
    pushUnique(known.properties, property);
    implied.set(pair, known);
  }
  for (const { from, to, sides, properties } of implied.values()) {
    const kind =
      sides.size === 2
        ? "targetSubjectsAndObjectsOf"
        : sides.has("subjects")
          ? "targetSubjectsOf"
          : "targetObjectsOf";
    const key = `${kind} ${from} ${to}`;
    edges.set(key, { key, from, to, kind, forward: properties, backward: [] });
  }

  for (const { subClass, superClass } of anonymousSuperClasses) {
    const [from, to] = [termKey(subClass), termKey(superClass)];
    if (from !== to && nodes.has(from) && nodes.has(to)) addEdge(from, to, "subClassOf");
  }

  for (const { expression, operand } of operands) {
    const [from, to] = [termKey(expression), termKey(operand)];
    if (from !== to && nodes.has(from) && nodes.has(to)) addEdge(from, to, "operand");
  }

  for (const { subject, property, target, datatype } of relations) {
    const from = termKey(subject);
    const node = nodes.get(from);
    if (!node) continue;
    const to = target && termKey(target);
    if (to && to !== from && nodes.has(to)) {
      const [a, b] = from < to ? [from, to] : [to, from];
      const key = `property ${a} ${b}`;
      let edge = edges.get(key);
      if (!edge) {
        edge = { key, from: a, to: b, kind: "property", forward: [], backward: [] };
        edges.set(key, edge);
      }
      pushUnique(from === a ? edge.forward : edge.backward, property);
    }
    const attribute: Attribute = {
      property,
      ...(target && { target }),
      ...(datatype && { datatype }),
    };
    const same = (other: Attribute) =>
      other.property.equals(property) &&
      !!other.target === !!target &&
      (!target || other.target!.equals(target)) &&
      !!other.datatype === !!datatype &&
      (!datatype || other.datatype!.equals(datatype));
    // A property without a range next to the same one with a range says nothing new.
    if (node.attributes.some(same)) continue;
    node.attributes.push(attribute);
  }
  for (const node of nodes.values()) {
    node.attributes = node.attributes.filter(
      (attribute, _, all) =>
        attribute.target ||
        attribute.datatype ||
        !all.some((other) => other !== attribute && other.property.equals(attribute.property)),
    );
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}
