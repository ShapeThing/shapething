import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { termKey } from "@/helpers/termKey.ts";
import type { NodeExpression } from "@/nodeExpressions/ast.ts";
import { walkPropertyPath } from "@/structure/paths/walkPropertyPath.ts";

/**
 * Whether `expression`, for each of `focusNodes`, reads only data the local `dataGraph` holds in
 * full - so evaluating it locally gives what Environment.dataEndpoint would, and the local result
 * (unsaved edits included) can be used without asking the endpoint.
 *
 * The local dataGraph is taken to hold the complete description of each focus node: all of its
 * own triples, and those of the blank nodes in it (a form's one resource, a table page's rows - see
 * collection/collectionQuery.ts's pageDescriptionQuery). So a read is complete when it asks for the
 * triples of a focus node or a blank node (a blank node exists only within its resource, its
 * incoming triples included), or of a literal (which has none anywhere). Anything else - another
 * resource's triples, the incoming triples of an IRI (sh:inversePath), every instance of a class -
 * may lie outside the loaded data.
 *
 * The reads are found by walking the expression over the local data itself rather than by looking
 * at its syntax alone: ( ex:address ex:city ) through a blank node is local, through an IRI it is
 * not. Where a node set can't be known up front (a function's output) it is treated as unknown,
 * and a path from it as not local.
 */
export function readsOnlyLocalData(
  expression: NodeExpression,
  focusNodes: Term[],
  dataGraph: RdfStore,
): boolean {
  const complete = new Set(focusNodes.map(termKey));
  let local = true;

  const isComplete = (term: Term | null | undefined) =>
    !!term &&
    (term.termType === "BlankNode" || term.termType === "Literal" || complete.has(termKey(term)));

  // walkPropertyPath only ever asks with a bound subject (forward) or a bound object (inverse).
  const reader: Pick<RdfStore, "getQuads"> = {
    getQuads: (subject, predicate, object, graph) => {
      if (subject ? !isComplete(subject) : !(object && object.termType === "BlankNode")) {
        local = false;
      }
      return dataGraph.getQuads(subject, predicate, object, graph);
    },
  };

  walkNodeExpressionReads(expression, focusNodes, reader, {
    unbounded: () => {
      local = false;
    },
    stopped: () => !local,
  });
  return local;
}

/**
 * Walks `expression` for `focusNodes` over `reader` the way evaluating it would read the data:
 * every path hop goes through `reader.getQuads()`. readsOnlyLocalData uses it to see where those
 * reads go; useDeactivatedShapes runs it over a reactive store inside a tracked read, so exactly
 * the triples the expression depends on are watched. `unbounded` is called where a read can't be
 * known up front (a path from a function's output, every instance of a class, every node matching
 * a shape); `stopped` lets the caller end the walk early.
 */
export function walkNodeExpressionReads(
  expression: NodeExpression,
  focusNodes: Term[],
  reader: Pick<RdfStore, "getQuads">,
  callbacks: { unbounded: () => void; stopped?: () => boolean },
): void {
  const unbounded = callbacks.unbounded;
  const stopped = callbacks.stopped ?? (() => false);

  // The nodes `expression` may output for focus nodes `focus` - undefined when unknown. Literals
  // (counts, sums, booleans) are left out: a path from a literal reads nothing.
  const nodes = (expression: NodeExpression, focus: Term[]): Term[] | undefined => {
    if (stopped()) return [];
    switch (expression.type) {
      case "constant":
        return [expression.term];
      case "list":
        return expression.terms;
      case "empty":
        return [];
      case "var":
        return focus;
      case "pathValues": {
        const starts = expression.focusNode ? nodes(expression.focusNode, focus) : focus;
        if (!starts) {
          unbounded();
          return [];
        }
        return starts.flatMap((start) => walkPropertyPath(expression.path, start, reader));
      }
      case "exists":
      case "count":
      case "sum":
      case "min":
      case "max":
        nodes(expression.nodes, focus);
        return [];
      case "if": {
        nodes(expression.condition, focus);
        return union([
          expression.thenExpression ? nodes(expression.thenExpression, focus) : [],
          expression.elseExpression ? nodes(expression.elseExpression, focus) : [],
        ]);
      }
      case "distinct":
      case "limit":
      case "offset":
        return nodes(expression.nodes, focus);
      case "remove":
        nodes(expression.remove, focus);
        return nodes(expression.nodes, focus);
      case "intersection":
      case "concat":
        return union(expression.items.map((item) => nodes(item, focus)));
      case "orderBy": {
        const items = nodes(expression.nodes, focus);
        if (!items) {
          unbounded();
          return [];
        }
        nodes(expression.key, items);
        return items;
      }
      case "flatMap": {
        const items = expression.nodes ? nodes(expression.nodes, focus) : focus;
        if (!items) {
          unbounded();
          return [];
        }
        return nodes(expression.expression, items);
      }
      case "function":
        for (const arg of expression.args) nodes(arg, focus);
        return undefined;
      // Every instance of a class, every node matching a shape: the whole dataset.
      case "instancesOf":
      case "nodesMatching":
      case "filterShape":
      case "findFirst":
      case "matchAll":
      case "conformsToShape":
        unbounded();
        return [];
    }
  };

  nodes(expression, focusNodes);
}

function union(sets: (Term[] | undefined)[]): Term[] | undefined {
  return sets.some((set) => set === undefined) ? undefined : (sets.flat() as Term[]);
}
