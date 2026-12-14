import type { Term } from "@rdfjs/types";
import { factory } from "@/helpers/factory.ts";
import { matchesRange } from "@/helpers/bestByLanguage.ts";
import { st, xsd } from "@/helpers/namespaces.ts";
import type { ExpressionContext } from "@/nodeExpressions/contextFunctions.ts";

const SPARQL_NOT = factory.namedNode("http://www.w3.org/ns/sparql#logical-not");

// The minimal structural surface of shacl-engine's FunctionContext and grapoi pointers used here -
// hand-rolled like src/types/shacl-engine.d.ts, since the package publishes no types.
type Pointer = {
  term?: Term;
  terms: Term[];
  isList(): boolean;
  list(): Iterable<Pointer>;
  out(predicates: Term[]): Pointer;
  node(terms: Term[]): Pointer;
};
type Evaluated = Pointer | Term[] | { terms?: Term[]; term?: Term };
type ShapeContext = { focusNode: Pointer };
type FunctionContext = {
  expression: Pointer;
  functionRegistry: { compile(ptr: Pointer): (context: ShapeContext) => Promise<Evaluated> };
};
type Compiler = (funcContext: FunctionContext) => (context: ShapeContext) => Promise<Pointer>;

/**
 * The renderer's own node expression functions, for shacl-engine (Engine's `functions` option) -
 * so validation evaluates an expression-valued sh:deactivated the same way the form does (see
 * resolution/deactivation.ts), instead of failing to compile the shape:
 *
 * - st:prefersLanguageIn / st:editsLanguageIn - see nodeExpressions/contextFunctions.ts. The
 *   languages are fixed per engine, so a caller that knows them builds its engine with them (and a
 *   new one when they change); without them the functions are false.
 * - sparql:logical-not - SPARQL 1.2's logical-not, the `!` operator: shacl-engine has none.
 */
export function shaclEngineContextFunctions(context: ExpressionContext = {}): [Term, Compiler][] {
  const languageIn =
    (predicate: Term, language: string | undefined): Compiler =>
    (funcContext) => {
      const argument = funcContext.expression.out([predicate]);
      const ranges = (
        argument.isList() ? [...argument.list()].flatMap((item) => item.terms) : argument.terms
      ).map((term) => term.value);
      const value = !!language && ranges.some((range) => matchesRange(language, range));
      return async ({ focusNode }) => focusNode.node([boolean(value)]);
    };

  const not: Compiler = (funcContext) => {
    const argument = funcContext.expression.out([SPARQL_NOT]);
    const [operand] = argument.isList() ? [...argument.list()] : [argument];
    const evaluate = funcContext.functionRegistry.compile(operand);
    return async (shapeContext) => {
      const [term] = termsOf(await evaluate(shapeContext));
      const isTrue = term?.termType === "Literal" && (term.value === "true" || term.value === "1");
      return shapeContext.focusNode.node([boolean(!isTrue)]);
    };
  };

  return [
    [st("prefersLanguageIn"), languageIn(st("prefersLanguageIn"), context.interfaceLanguage)],
    [st("editsLanguageIn"), languageIn(st("editsLanguageIn"), context.contentLanguage)],
    [SPARQL_NOT, not],
  ];
}

function termsOf(result: Evaluated): Term[] {
  if (Array.isArray(result)) return result;
  if (result.terms) return result.terms;
  return result.term ? [result.term] : [];
}

function boolean(value: boolean): Term {
  return factory.literal(String(value), xsd("boolean"));
}
