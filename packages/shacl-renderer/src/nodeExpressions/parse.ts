import type { NamedNode, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { rdf, sh } from "@/helpers/namespaces.ts";
import { getRdfList } from "@/helpers/rdfList.ts";
import { parsePathNode } from "@/structure/paths/parsePropertyPath.ts";
import type { NodeExpression } from "@/nodeExpressions/ast.ts";

const SHNEX = "http://www.w3.org/ns/shacl-node-expr#";

/** The SHACL node expressions namespace, as the editor's draft uses it. */
export function shnex(localName: string): NamedNode {
  return factory.namedNode(`${SHNEX}${localName}`);
}

export class NodeExpressionParseError extends Error {}

/**
 * Parses the node expression `node` in `shapesGraph`. A constant (IRI, literal, triple term) is
 * itself; a blank node is a named parameter function (keyed by a shnex: predicate), a list
 * parameter function (one triple, its predicate the function), a list of constants, or `[]`.
 */
export function parseNodeExpression(node: Term, shapesGraph: RdfStore): NodeExpression {
  if (node.termType !== "BlankNode") return { type: "constant", term: node };

  const quads = shapesGraph.getQuads(node);
  if (quads.length === 0) return { type: "empty" };

  const value = (localName: string) => shapesGraph.getQuads(node, shnex(localName))[0]?.object;
  const parse = (term: Term) => parseNodeExpression(term, shapesGraph);
  const list = (term: Term) => getRdfList(term, shapesGraph).map(parse);
  const nodes = value("nodes");
  const optionalNodes = nodes ? parse(nodes) : undefined;
  const requiredNodes = (name: string) => {
    if (!nodes) throw new NodeExpressionParseError(`shnex:${name} needs shnex:nodes`);
    return parse(nodes);
  };

  if (value("var")) return { type: "var", name: value("var")!.value };

  if (value("pathValues")) {
    const focusNode = value("focusNode");
    return {
      type: "pathValues",
      path: parsePathNode(value("pathValues")!, shapesGraph),
      ...(focusNode ? { focusNode: parse(focusNode) } : {}),
    };
  }

  if (value("exists")) return { type: "exists", nodes: parse(value("exists")!) };

  if (value("if")) {
    const thenTerm = value("then");
    const elseTerm = value("else");
    if (!thenTerm && !elseTerm) {
      throw new NodeExpressionParseError("shnex:if needs shnex:then or shnex:else");
    }
    return {
      type: "if",
      condition: parse(value("if")!),
      ...(thenTerm ? { thenExpression: parse(thenTerm) } : {}),
      ...(elseTerm ? { elseExpression: parse(elseTerm) } : {}),
    };
  }

  // Named parameter functions whose key holds the input nodes.
  for (const type of ["distinct", "count", "sum", "min", "max"] as const) {
    if (value(type)) return { type, nodes: parse(value(type)!) };
  }

  if (value("intersection")) return { type: "intersection", items: list(value("intersection")!) };
  if (value("concat")) return { type: "concat", items: list(value("concat")!) };
  if (value("remove")) {
    return { type: "remove", nodes: requiredNodes("remove"), remove: parse(value("remove")!) };
  }
  if (value("limit")) {
    return { type: "limit", nodes: requiredNodes("limit"), limit: integer(value("limit")!) };
  }
  if (value("offset")) {
    return { type: "offset", nodes: requiredNodes("offset"), offset: integer(value("offset")!) };
  }
  if (value("orderBy")) {
    return {
      type: "orderBy",
      nodes: requiredNodes("orderBy"),
      key: parse(value("orderBy")!),
      descending: value("desc")?.value === "true",
    };
  }
  if (value("flatMap")) {
    return {
      type: "flatMap",
      expression: parse(value("flatMap")!),
      ...(optionalNodes ? { nodes: optionalNodes } : {}),
    };
  }
  if (value("instancesOf")) return { type: "instancesOf", classes: parse(value("instancesOf")!) };

  if (value("filterShape")) {
    return {
      type: "filterShape",
      shape: value("filterShape")!,
      nodes: requiredNodes("filterShape"),
    };
  }
  for (const type of ["findFirst", "matchAll"] as const) {
    if (value(type)) {
      return { type, shape: value(type)!, ...(optionalNodes ? { nodes: optionalNodes } : {}) };
    }
  }
  if (value("nodesMatching")) return { type: "nodesMatching", shape: value("nodesMatching")! };
  if (value("conformsToShape")) {
    const [nodeArg, shapeArg, ...rest] = list(value("conformsToShape")!);
    if (!nodeArg || !shapeArg || rest.length > 0) {
      throw new NodeExpressionParseError("shnex:conformsToShape takes ( node shape )");
    }
    return { type: "conformsToShape", node: nodeArg, shape: shapeArg };
  }

  // A list of constants: [ rdf:first ... ; rdf:rest ... ].
  if (shapesGraph.getQuads(node, rdf("first")).length > 0) {
    return { type: "list", terms: getRdfList(node, shapesGraph) };
  }

  // A list parameter function: a single triple, predicate = function, object = argument list.
  if (quads.length === 1 && !quads[0].predicate.value.startsWith(SHNEX)) {
    const [{ predicate, object }] = quads;
    const isList =
      object.equals(rdf("nil")) || shapesGraph.getQuads(object, rdf("first")).length > 0;
    return {
      type: "function",
      function: predicate as NamedNode,
      args: isList ? list(object) : [parse(object)],
    };
  }

  throw new NodeExpressionParseError(
    `Not a node expression: ${quads.map((quad) => `<${quad.predicate.value}>`).join(", ")}`,
  );
}

/**
 * The sh:values node expression of the first of `shapes` that has one, parsed. `undefined`
 * without one, or when it doesn't parse (warned about).
 */
export function valuesExpressionOf(
  shapes: Term[],
  shapesGraph: RdfStore,
): NodeExpression | undefined {
  for (const shape of shapes) {
    const node = shapesGraph.getQuads(shape, sh("values"))[0]?.object;
    if (!node) continue;
    try {
      return parseNodeExpression(node, shapesGraph);
    } catch (error) {
      console.warn(`sh:values on ${shape.value}:`, error);
      return undefined;
    }
  }
  return undefined;
}

function integer(term: Term): number {
  const number = Number(term.value);
  if (term.termType !== "Literal" || !Number.isInteger(number) || number < 0) {
    throw new NodeExpressionParseError(`Expected a non-negative integer, got ${term.value}`);
  }
  return number;
}
