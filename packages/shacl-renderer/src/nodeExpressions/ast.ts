import type { NamedNode, Term } from "@rdfjs/types";
import type { PropertyPath } from "@/structure/paths/parsePropertyPath.ts";

/**
 * SHACL 1.2 node expressions (https://w3c.github.io/data-shapes/shacl12-node-expr/), parsed from
 * the shapes graph into a tree. parse.ts builds it, toSparql.ts compiles it. Every expression
 * evaluates, for one focus node, to a list of nodes.
 */
export type NodeExpression =
  // IRI, literal or triple term: evaluates to itself.
  | { type: "constant"; term: Term }
  // A list of constants: its members.
  | { type: "list"; terms: Term[] }
  // `[]`: the empty list.
  | { type: "empty" }
  // shnex:var. Only "focusNode" is defined without a scope.
  | { type: "var"; name: string }
  // shnex:pathValues, optionally from another shnex:focusNode.
  | { type: "pathValues"; path: PropertyPath; focusNode?: NodeExpression }
  | { type: "exists"; nodes: NodeExpression }
  | {
      type: "if";
      condition: NodeExpression;
      thenExpression?: NodeExpression;
      elseExpression?: NodeExpression;
    }
  | { type: "distinct"; nodes: NodeExpression }
  | { type: "intersection"; items: NodeExpression[] }
  | { type: "concat"; items: NodeExpression[] }
  | { type: "remove"; nodes: NodeExpression; remove: NodeExpression }
  | { type: "limit"; nodes: NodeExpression; limit: number }
  | { type: "offset"; nodes: NodeExpression; offset: number }
  | { type: "orderBy"; nodes: NodeExpression; key: NodeExpression; descending: boolean }
  // shnex:flatMap: `expression` runs with each of `nodes` as its focus node.
  | { type: "flatMap"; expression: NodeExpression; nodes?: NodeExpression }
  | { type: "count" | "sum" | "min" | "max"; nodes: NodeExpression }
  | { type: "instancesOf"; classes: NodeExpression }
  // Needs SHACL validation of the candidate nodes. Parsed, but not compiled to SPARQL.
  | {
      type: "filterShape" | "findFirst" | "matchAll";
      shape: Term;
      nodes?: NodeExpression;
    }
  | { type: "nodesMatching"; shape: Term }
  | { type: "conformsToShape"; node: NodeExpression; shape: NodeExpression }
  // A list parameter function: sparql:concat ( ... ), or a custom function IRI.
  | { type: "function"; function: NamedNode; args: NodeExpression[] };

export type NodeExpressionType = NodeExpression["type"];
