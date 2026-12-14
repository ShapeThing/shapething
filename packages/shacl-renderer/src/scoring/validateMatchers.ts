import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { rdf, shui } from "@/helpers/namespaces.ts";
import { decodeQuads, storeFromQuads } from "@/helpers/quadTuples.ts";
import { getShaclEngine } from "@/validation/validate.ts";
// Turtle parsed at build time (see build/ttlQuadsPlugin.ts).
import matcherShapesEncoded from "@/scoring/matcherShapes.ttl?quads";

const matcherShapes = storeFromQuads(decodeQuads(matcherShapesEncoded));

/** Thrown by the score function for a scoring graph with malformed widget matchers (SHACL UI 4.5.1). */
export class MalformedWidgetMatcherError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Malformed widget matchers in the scoring graph:\n- ${problems.join("\n- ")}`);
    this.name = "MalformedWidgetMatcherError";
  }
}

// One validation per scoring graph - the graphs are shared, read-only stores (see split.ts). The
// size is kept alongside as a cheap guard for a caller's store that is changed afterwards.
const checked = new WeakMap<RdfStore, { size: number; result: Promise<void> }>();

/**
 * Validates every shui:WidgetScore and shui:WidgetAcceptMatcher in `scoringGraph` against the
 * matcher validation shapes graph (SHACL UI 4.7, see matcherShapes.ttl), and checks that every
 * shape they reference has triples of its own there. Rejects with a MalformedWidgetMatcherError
 * listing every problem; resolves when the matchers are well-formed.
 */
export function validateMatchers(scoringGraph: RdfStore): Promise<void> {
  const cached = checked.get(scoringGraph);
  if (cached && cached.size === scoringGraph.size) return cached.result;
  const result = runValidation(scoringGraph);
  checked.set(scoringGraph, { size: scoringGraph.size, result });
  return result;
}

/**
 * Records that `scoringGraph`'s matchers are well-formed without validating them here: for a
 * bundled scoring graph that validateMatchers already accepted at build time (see
 * scoring/precomputed.ts). The size guard still applies - a store changed afterwards is validated
 * again.
 */
export function markMatchersValid(scoringGraph: RdfStore): void {
  checked.set(scoringGraph, { size: scoringGraph.size, result: Promise.resolve() });
}

const label = (term: Term) => (term.termType === "BlankNode" ? `_:${term.value}` : term.value);

async function runValidation(scoringGraph: RdfStore): Promise<void> {
  const problems: string[] = [];

  const report = await getShaclEngine(matcherShapes).validate({
    dataset: scoringGraph.asDataset(),
  });
  for (const result of report.results) {
    // shacl-engine's Result carries the path, though its typings leave it out.
    const path = (result as { path?: { predicates?: Term[] }[] }).path?.[0]?.predicates?.[0];
    const message = result.message?.[0]?.value;
    problems.push(
      `${label(result.focusNode.term)}${path ? ` ${path.value}` : ""}: ${message ?? result.constraintComponent?.value ?? "does not conform"}`,
    );
  }

  for (const type of [shui("WidgetScore"), shui("WidgetAcceptMatcher")]) {
    for (const { subject: matcher } of scoringGraph.getQuads(null, rdf("type"), type)) {
      for (const predicate of [shui("dataGraphShape"), shui("shapesGraphShape")]) {
        for (const { object: shape } of scoringGraph.getQuads(matcher, predicate)) {
          if (shape.termType === "Literal") continue; // reported by the shapes above
          if (scoringGraph.getQuads(shape).length === 0) {
            problems.push(
              `${label(matcher)} ${predicate.value}: references ${label(shape)}, which has no triples in the scoring graph`,
            );
          }
        }
      }
    }
  }

  if (problems.length) throw new MalformedWidgetMatcherError(problems);
}
