import { useEffect, useMemo, useRef, useState } from "react";
import type { NamedNode, Term } from "@rdfjs/types";
import { suggestedValuesExpressions } from "@/helpers/suggestedValues.ts";
import type { RdfStore } from "rdf-stores";
import { getReactivity } from "@/helpers/reactiveRdfStore.ts";
import { dataEndpointKey, dataEndpointSource, type QuerySource } from "@/helpers/queryEngine.ts";
import { termKey } from "@/helpers/termKey.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import type { NodeExpression } from "@/nodeExpressions/ast.ts";
import { evaluateNodeExpression } from "@/nodeExpressions/evaluate.ts";
import { readsOnlyLocalData } from "@/nodeExpressions/locality.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";

const EVERY_WRITE = [{ subject: null, predicate: null, object: null, graph: null }];
const NONE: Term[] = [];

/** Per expression, its output nodes per focus node (by termKey); undefined for no expression. */
export type DerivedValues = (Map<string, Term[]> | undefined)[];

/**
 * Evaluates each of `expressions` for all of `focusNodes`, one query per expression (see
 * evaluateNodeExpression). Without Environment.dataEndpoint that is against `dataGraph`. With it,
 * an expression that reads only the focus nodes' own data (see readsOnlyLocalData) still runs
 * against `dataGraph` - which holds that data in full, unsaved edits included - and only the rest
 * falls back to the endpoint. Local evaluations rerun on every write to `dataGraph`, since any
 * triple can change what an expression derives (or whether it still reads only local data);
 * endpoint results are kept until the expressions or focus nodes change, as local writes never
 * reach the endpoint. Undefined per expression until the first evaluation resolves; an expression
 * that can't be evaluated gives an empty map (warned about).
 */
export function useNodeExpressionResults(
  expressions: (NodeExpression | undefined)[],
  focusNodes: Term[],
  dataGraph: RdfStore,
): DerivedValues {
  const { dataEndpoint, corsProxyUrl } = useEnvironment();
  const [revision, setRevision] = useState(0);
  const [results, setResults] = useState<{ key: string; values: DerivedValues }>();
  // Endpoint evaluations of the current key, by expression index: a local write reruns the local
  // ones only.
  const endpointResults = useRef<{
    key: string;
    byIndex: Map<number, Promise<Map<string, Term[]>>>;
  }>(undefined);
  const hasExpression = expressions.some(Boolean);
  // What the evaluation depends on, by value: callers build these arrays on every render.
  const key = `${expressions.map((expression) => JSON.stringify(expression ?? null)).join("\n")}@${focusNodes.map(termKey).join("\n")}@${dataEndpointKey(dataEndpoint)}`;

  useEffect(
    () =>
      hasExpression
        ? getReactivity(dataGraph)?.subscribe(EVERY_WRITE, () => setRevision((r) => r + 1))
        : undefined,
    [dataGraph, hasExpression],
  );

  useEffect(() => {
    if (!hasExpression) return;
    let cancelled = false;
    if (endpointResults.current?.key !== key) endpointResults.current = { key, byIndex: new Map() };
    const cached = endpointResults.current.byIndex;
    const evaluate = (expression: NodeExpression, source: QuerySource) =>
      evaluateNodeExpression(expression, focusNodes, source, { corsProxyUrl }).catch(
        (error: unknown) => {
          console.warn("A node expression could not be evaluated:", error);
          return new Map<string, Term[]>();
        },
      );
    Promise.all(
      expressions.map((expression, index) => {
        if (!expression) return undefined;
        if (!dataEndpoint || readsOnlyLocalData(expression, focusNodes, dataGraph)) {
          return evaluate(expression, { kind: "local", store: dataGraph });
        }
        if (!cached.has(index)) {
          cached.set(index, evaluate(expression, dataEndpointSource(dataEndpoint)));
        }
        return cached.get(index);
      }),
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands in for expressions, focusNodes and dataEndpoint
  }, [key, dataGraph, hasExpression, revision, corsProxyUrl]);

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

/**
 * The IRIs the node expressions among this property's st:suggestedValues give for its focus node
 * (see suggestedValuesExpressions), in order, once each. Empty without one and until they resolve.
 */
export function useSuggestedExpressionValues(element: PropertyUIElement): NamedNode[] {
  const expressions = useMemo(() => suggestedValuesExpressions(element), [element]);
  const results = useNodeExpressionResults(expressions, [element.focusNode], element.dataGraph);
  return useMemo(() => {
    const values = new Map<string, NamedNode>();
    for (const map of results) {
      for (const term of map?.get(termKey(element.focusNode)) ?? []) {
        if (term.termType === "NamedNode") values.set(term.value, term);
      }
    }
    return values.size ? [...values.values()] : NO_IRIS;
  }, [results, element.focusNode]);
}

const NO_IRIS: NamedNode[] = [];
