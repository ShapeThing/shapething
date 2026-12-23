import type { DatasetCore, Quad, Term } from "@rdfjs/types";
import { factory } from "@/helpers/factory.ts";
import { termKey } from "@/helpers/termKey.ts";

function matchesTerm(pattern: Term | null | undefined, term: Term): boolean {
  return !pattern || pattern.equals(term);
}

// How many different triples a base holds, whatever the graph. Counting takes a walk over all of it,
// and shacl-engine asks for the size at every shape it validates, so it is counted once per base
// object: a caller that checks many values makes its views on one `base`.
const tripleCounts = new WeakMap<DatasetCore, number>();
function tripleCount(base: DatasetCore, count: () => number): number {
  let known = tripleCounts.get(base);
  if (known === undefined) tripleCounts.set(base, (known = count()));
  return known;
}

/**
 * A read-only DatasetCore view of `base` plus `extra` - for validating a hypothetical triple (e.g.
 * a candidate value on a synthetic focus node) against a live dataGraph without copying it or
 * writing into it. match() returns another such view, so nested matches (as shacl-engine/grapoi
 * do when walking paths and lists) keep seeing `extra`. `extra` is assumed not to overlap `base`.
 *
 * Every graph is merged into the default graph, a triple that several graphs state given once:
 * grapoi stays in the graph of the triple it last followed, so from an `extra` quad it would never
 * reach what `base` keeps in a named graph.
 *
 * `exclude`, when given, hides the `base` quads it returns true for - e.g. a property shape's own
 * cardinality, for checking one value in isolation - again without copying `base`.
 */
export function datasetWithQuads(
  base: DatasetCore,
  extra: Quad[],
  exclude?: (quad: Quad) => boolean,
): DatasetCore {
  const baseQuads = function* () {
    const seen = new Set<string>();
    for (const quad of base) {
      if (exclude?.(quad)) continue;
      const key = [quad.subject, quad.predicate, quad.object].map(termKey).join(" ");
      if (seen.has(key)) continue;
      seen.add(key);
      yield quad.graph.termType === "DefaultGraph"
        ? quad
        : factory.quad(quad.subject, quad.predicate, quad.object);
    }
  };
  const quads = function* () {
    yield* baseQuads();
    yield* extra;
  };
  const match = (
    subject?: Term | null,
    predicate?: Term | null,
    object?: Term | null,
    graph?: Term | null,
  ): DatasetCore =>
    // There is only the default graph, so nothing in any other.
    graph && graph.termType !== "DefaultGraph"
      ? datasetWithQuads(base, [], () => true)
      : datasetWithQuads(
          base.match(subject, predicate, object),
          extra.filter(
            (quad) =>
              matchesTerm(subject, quad.subject) &&
              matchesTerm(predicate, quad.predicate) &&
              matchesTerm(object, quad.object),
          ),
          exclude,
        );
  return {
    get size() {
      const count = () => [...baseQuads()].length;
      return (exclude ? count() : tripleCount(base, count)) + extra.length;
    },
    has: (quad) => match(quad.subject, quad.predicate, quad.object, quad.graph).size > 0,
    match,
    add: () => {
      throw new Error("datasetWithQuads() is read-only");
    },
    delete: () => {
      throw new Error("datasetWithQuads() is read-only");
    },
    [Symbol.iterator]: quads,
  };
}
