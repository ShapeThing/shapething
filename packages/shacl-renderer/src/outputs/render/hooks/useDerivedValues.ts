import { useEffect, useState } from "react";
import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { getReactivity } from "@/helpers/reactiveRdfStore.ts";
import type { QuerySource } from "@/helpers/queryEngine.ts";
import { termKey } from "@/helpers/termKey.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import type { NodeExpression } from "@/nodeExpressions/ast.ts";
import { evaluateNodeExpression } from "@/nodeExpressions/evaluate.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";

const EVERY_WRITE = [{ subject: null, predicate: null, object: null, graph: null }];
const NONE: Term[] = [];

/** Per expression, its output nodes per focus node (by termKey); undefined for no expression. */
export type DerivedValues = (Map<string, Term[]> | undefined)[];

/**
 * Evaluates each of `expressions` for all of `focusNodes`, one query per expression (see
 * evaluateNodeExpression), as SPARQL against Environment.dataEndpoint, else `dataGraph`. Against
 * the dataGraph they are re-evaluated on every write, since any triple can change what an
 * expression derives; local writes never reach an endpoint. Undefined per expression until the
 * first evaluation resolves; an expression that can't be evaluated gives an empty map (warned
 * about).
 */
export function useNodeExpressionResults(
  expressions: (NodeExpression | undefined)[],
  focusNodes: Term[],
  dataGraph: RdfStore,
): DerivedValues {
  const { dataEndpoint, corsProxyUrl } = useEnvironment();
  const [revision, setRevision] = useState(0);
  const [results, setResults] = useState<{ key: string; values: DerivedValues }>();
  const hasExpression = expressions.some(Boolean);
  // What the evaluation depends on, by value: callers build these arrays on every render.
  const key = `${expressions.map((expression) => JSON.stringify(expression ?? null)).join("\n")}@${focusNodes.map(termKey).join("\n")}`;

  useEffect(
    () =>
      hasExpression && !dataEndpoint
        ? getReactivity(dataGraph)?.subscribe(EVERY_WRITE, () => setRevision((r) => r + 1))
        : undefined,
    [dataGraph, hasExpression, dataEndpoint],
  );

  useEffect(() => {
    if (!hasExpression) return;
    let cancelled = false;
    const source: QuerySource = dataEndpoint
      ? { kind: "endpoint", url: dataEndpoint }
      : { kind: "local", store: dataGraph };
    Promise.all(
      expressions.map((expression) =>
        expression
          ? evaluateNodeExpression(expression, focusNodes, source, { corsProxyUrl }).catch(
              (error: unknown) => {
                console.warn("sh:values could not be evaluated:", error);
                return new Map<string, Term[]>();
              },
            )
          : undefined,
      ),
    ).then((values) => {
      if (cancelled) return;
      // An unchanged outcome keeps the previous state, so an unrelated write doesn't re-render.
      setResults((previous) =>
        previous?.key === key && signature(previous.values) === signature(values)
          ? previous
          : { key, values },
      );
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands in for expressions and focusNodes
  }, [key, dataGraph, hasExpression, revision, dataEndpoint, corsProxyUrl]);

  return results?.key === key ? results.values : expressions.map(() => undefined);
}

/**
 * The values of this property's sh:values node expression for its focus node (see
 * PropertyUIElement.valuesExpression and useNodeExpressionResults). Empty without an expression and
 * until it resolves.
 */
export function useDerivedValues(element: PropertyUIElement): Term[] {
  const [results] = useNodeExpressionResults(
    [element.valuesExpression()],
    [element.focusNode],
    element.dataGraph,
  );
  return results?.get(termKey(element.focusNode)) ?? NONE;
}

function signature(values: DerivedValues): string {
  return values
    .map((map) =>
      map
        ? [...map].map(([focus, terms]) => `${focus}=${terms.map(termKey).join(",")}`).join(";")
        : "-",
    )
    .join("|");
}
