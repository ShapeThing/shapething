import type { Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { sh, xsd } from "@/helpers/namespaces.ts";
import type { NodeExpression } from "@/nodeExpressions/ast.ts";
import { type ExpressionContext, substituteContext } from "@/nodeExpressions/contextFunctions.ts";
import { evaluateNodeExpression } from "@/nodeExpressions/evaluate.ts";
import { walkNodeExpressionReads } from "@/nodeExpressions/locality.ts";
import { NodeExpressionParseError, parseNodeExpression } from "@/nodeExpressions/parse.ts";
import { termKey } from "@/helpers/termKey.ts";

/** One shape whose sh:deactivated is a node expression, parsed. */
export type ConditionalDeactivation = {
  shape: Quad_Subject;
  expression: NodeExpression;
};

/**
 * Every shape in `shapesGraph` whose sh:deactivated is a node expression (a blank node) rather
 * than a plain `true`/`false` - the shapes deactivatedShapesForFocusNode has to evaluate. One that
 * doesn't parse is warned about and left out, so it stays active.
 */
export function conditionallyDeactivatedShapes(shapesGraph: RdfStore): ConditionalDeactivation[] {
  const result: ConditionalDeactivation[] = [];
  for (const quad of shapesGraph.getQuads(null, sh("deactivated"))) {
    if (quad.object.termType !== "BlankNode") continue;
    try {
      result.push({
        shape: quad.subject as Quad_Subject,
        expression: parseNodeExpression(quad.object, shapesGraph),
      });
    } catch (error) {
      if (!(error instanceof NodeExpressionParseError)) throw error;
      console.warn(
        `[shacl-renderer] sh:deactivated of <${quad.subject.value}> is not a node expression, the shape stays active:`,
        error.message,
      );
    }
  }
  return result;
}

/**
 * The shapes whose sh:deactivated node expression gives true for `focusNode` right now - the
 * sh:deactivated counterpart of resolution/targets.ts's shapesWhereTargetingFocusNode. Each
 * expression is evaluated against `dataGraph` (unsaved edits included) with the renderer-context
 * functions (st:prefersLanguageIn, st:editsLanguageIn) filled in from `context` first. A shape is
 * deactivated when the expression outputs the boolean true; an expression that can't be evaluated
 * is warned about and leaves its shape active.
 */
export async function deactivatedShapesForFocusNode(
  focusNode: Term,
  shapesGraph: RdfStore,
  dataGraph: RdfStore,
  context: ExpressionContext,
): Promise<Quad_Subject[]> {
  const conditional = conditionallyDeactivatedShapes(shapesGraph);
  if (conditional.length === 0) return [];

  const deactivated: Quad_Subject[] = [];
  for (const { shape, expression } of conditional) {
    try {
      const results = await evaluateNodeExpression(
        substituteContext(expression, context),
        [focusNode],
        { kind: "local", store: dataGraph },
      );
      if ((results.get(termKey(focusNode)) ?? []).some(isTrue)) deactivated.push(shape);
    } catch (error) {
      console.warn(
        `[shacl-renderer] sh:deactivated of <${shape.value}> could not be evaluated, the shape stays active:`,
        error,
      );
    }
  }
  return dedupeTerms(deactivated) as Quad_Subject[];
}

/**
 * Reads, through `dataGraph`, exactly the triples the sh:deactivated expressions of `conditional`
 * depend on for `focusNode` - for a caller tracking those reads (useDeactivatedShapes, inside
 * useReactiveRead), so only a write that could change an outcome re-evaluates. Returns false when
 * some read couldn't be pinned down (a path from a function's output, every instance of a class):
 * the caller then falls back to broad tracking, as useTargetWhereFragments does.
 */
export function readDeactivationDependencies(
  conditional: ConditionalDeactivation[],
  focusNode: Term,
  dataGraph: RdfStore,
): boolean {
  let bounded = true;
  for (const { expression } of conditional) {
    walkNodeExpressionReads(expression, [focusNode], dataGraph, {
      unbounded: () => {
        bounded = false;
      },
    });
  }
  return bounded;
}

function isTrue(term: Term): boolean {
  return (
    term.termType === "Literal" &&
    term.datatype.equals(xsd("boolean")) &&
    (term.value === "true" || term.value === "1")
  );
}
