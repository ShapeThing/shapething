import type { Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import {
  select,
  selectBindings,
  type QueryOptions,
  type QuerySource,
} from "@/helpers/queryEngine.ts";
import { termKey } from "@/helpers/termKey.ts";
import type { NodeExpression } from "@/nodeExpressions/ast.ts";
import { compileNodeExpression, NotCompilableError } from "@/nodeExpressions/toSparql.ts";

/**
 * Evaluates `expression` for every focus node in one query against `source`, the local store or
 * a SPARQL endpoint. Returns the output nodes per focus node (by termKey). An expression that
 * slices per focus node (shnex:limit, shnex:offset) runs once per focus node instead.
 */
export async function evaluateNodeExpression(
  expression: NodeExpression,
  focusNodes: Term[],
  source: QuerySource,
  options: QueryOptions = {},
): Promise<Map<string, Term[]>> {
  const results = new Map<string, Term[]>(focusNodes.map((node) => [termKey(node), []]));
  if (focusNodes.length === 0) return results;

  // A blank node has no query-text form, so a local store with blank focus nodes is queried as a
  // copy with its blank nodes as IRIs, mapped back in the results.
  const skolemized =
    source.kind === "local" && focusNodes.some((node) => node.termType === "BlankNode");
  const querySource: QuerySource = skolemized
    ? { kind: "local", store: skolemize(source.store) }
    : source;
  // An endpoint can't be asked about a blank node: those focus nodes get no values.
  const queryFocusNodes = skolemized
    ? focusNodes.map(toSkolem)
    : focusNodes.filter((node) => node.termType !== "BlankNode");
  if (queryFocusNodes.length === 0) return results;

  let queries: string[];
  try {
    queries = [compileNodeExpression(expression, queryFocusNodes)];
  } catch (error) {
    if (!(error instanceof NotCompilableError) || queryFocusNodes.length === 1) throw error;
    queries = queryFocusNodes.map((node) => compileNodeExpression(expression, [node]));
  }

  for (const query of queries) {
    for (const row of await rows(query, querySource, options)) {
      const focusNode = skolemized ? fromSkolem(row.focusNode) : row.focusNode;
      results.get(termKey(focusNode))?.push(skolemized ? fromSkolem(row.value) : row.value);
    }
  }
  return results;
}

const SKOLEM = "urn:shapething:blank-node:";

function toSkolem(term: Term): Term {
  return term.termType === "BlankNode" ? factory.namedNode(`${SKOLEM}${term.value}`) : term;
}

function fromSkolem(term: Term): Term {
  return term.termType === "NamedNode" && term.value.startsWith(SKOLEM)
    ? factory.blankNode(term.value.slice(SKOLEM.length))
    : term;
}

function skolemize(store: RdfStore): RdfStore {
  const copy = RdfStore.createDefault();
  for (const quad of store.getQuads()) {
    copy.addQuad(
      factory.quad(
        toSkolem(quad.subject) as Quad_Subject,
        quad.predicate,
        toSkolem(quad.object) as Quad_Object,
        quad.graph,
      ),
    );
  }
  return copy;
}

async function rows(
  query: string,
  source: QuerySource,
  options: QueryOptions,
): Promise<{ focusNode: Term; value: Term }[]> {
  if (source.kind === "local") {
    return (await select(query, source.store)) as { focusNode: Term; value: Term }[];
  }
  const bindings = await selectBindings(query, source, options);
  return bindings.map((binding) => ({
    focusNode: binding.get("focusNode")!,
    value: binding.get("value")!,
  }));
}
