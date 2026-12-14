import type { Term } from "@rdfjs/types";
import { factory } from "@/helpers/factory.ts";
import { matchesRange } from "@/helpers/bestByLanguage.ts";
import { st, xsd } from "@/helpers/namespaces.ts";
import type { NodeExpression } from "@/nodeExpressions/ast.ts";

/** The languages the renderer is showing right now, for the st: context functions below. */
export type ExpressionContext = {
  // The interface language: labels, buttons, the locale conventions of the form itself.
  interfaceLanguage?: string;
  // The active content language: the language literals are being read and edited in.
  contentLanguage?: string;
};

const FUNCTIONS: Record<string, keyof ExpressionContext> = {
  [st("prefersLanguageIn").value]: "interfaceLanguage",
  [st("editsLanguageIn").value]: "contentLanguage",
};

/**
 * Replaces every call of a renderer-context function in `expression` by its value as a constant,
 * so the rest compiles to SPARQL like any other node expression:
 *
 * - `[ st:prefersLanguageIn ( "ja" "zh" ) ]` - true when the interface language matches one of
 *   the language ranges (basic filtering, so "ja" matches "ja-JP"), false otherwise.
 * - `[ st:editsLanguageIn ( "ja" "zh" ) ]` - the same, for the active content language.
 *
 * Without the language in `context` (a caller outside a render tree) the call is false.
 */
export function substituteContext(
  expression: NodeExpression,
  context: ExpressionContext,
): NodeExpression {
  const visit = (node: NodeExpression): NodeExpression => {
    if (node.type === "function" && node.function.value in FUNCTIONS) {
      const language = context[FUNCTIONS[node.function.value]];
      const ranges = node.args.flatMap(constants).map((term) => term.value);
      return {
        type: "constant",
        term: boolean(!!language && ranges.some((range) => matchesRange(language, range))),
      };
    }
    return mapChildren(node, visit);
  };
  return visit(expression);
}

/** Whether `expression` calls one of the context functions anywhere. */
export function usesContext(expression: NodeExpression): boolean {
  let found = false;
  const visit = (node: NodeExpression): NodeExpression => {
    if (node.type === "function" && node.function.value in FUNCTIONS) found = true;
    return mapChildren(node, visit);
  };
  visit(expression);
  return found;
}

function constants(node: NodeExpression): Term[] {
  if (node.type === "constant") return [node.term];
  if (node.type === "list") return node.terms;
  return [];
}

function boolean(value: boolean): Term {
  return factory.literal(String(value), xsd("boolean"));
}

// `node` with `visit` applied to each of its direct sub-expressions.
function mapChildren(
  node: NodeExpression,
  visit: (node: NodeExpression) => NodeExpression,
): NodeExpression {
  switch (node.type) {
    case "constant":
    case "list":
    case "empty":
    case "var":
    case "nodesMatching":
      return node;
    case "pathValues":
      return node.focusNode ? { ...node, focusNode: visit(node.focusNode) } : node;
    case "exists":
    case "distinct":
    case "count":
    case "sum":
    case "min":
    case "max":
    case "limit":
    case "offset":
      return { ...node, nodes: visit(node.nodes) };
    case "if":
      return {
        ...node,
        condition: visit(node.condition),
        ...(node.thenExpression ? { thenExpression: visit(node.thenExpression) } : {}),
        ...(node.elseExpression ? { elseExpression: visit(node.elseExpression) } : {}),
      };
    case "intersection":
    case "concat":
      return { ...node, items: node.items.map(visit) };
    case "remove":
      return { ...node, nodes: visit(node.nodes), remove: visit(node.remove) };
    case "orderBy":
      return { ...node, nodes: visit(node.nodes), key: visit(node.key) };
    case "flatMap":
      return {
        ...node,
        expression: visit(node.expression),
        ...(node.nodes ? { nodes: visit(node.nodes) } : {}),
      };
    case "instancesOf":
      return { ...node, classes: visit(node.classes) };
    case "filterShape":
    case "findFirst":
    case "matchAll":
      return node.nodes ? { ...node, nodes: visit(node.nodes) } : node;
    case "conformsToShape":
      return { ...node, node: visit(node.node), shape: visit(node.shape) };
    case "function":
      return { ...node, args: node.args.map(visit) };
  }
}
