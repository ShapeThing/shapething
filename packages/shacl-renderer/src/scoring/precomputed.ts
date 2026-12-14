import type { RdfStore } from "rdf-stores";
import { seedValueOnlyResults } from "@/scoring/helpers.ts";
import { MODES, scoringGraphFor } from "@/scoring/split.ts";
import { markMatchersValid } from "@/scoring/validateMatchers.ts";
import type { WidgetMode } from "@/widgets/lookup.ts";
import type { Widgets } from "@/widgets/types.ts";

// What the build computes about the bundled scoring graph (see scoring/precompute.ts and
// build/precomputedScoringPlugin.ts), so a page with the bundled widgets doesn't have to:
// - that every mode's matchers are well-formed - validateMatchers ran on them at build time, and
//   a malformed one fails the build instead;
// - the value side of the matchers: for every shui:dataGraphShape that only looks at a value's
//   kind (and file extension), whether a value of each class conforms - computed by running the
//   SHACL engine on a value of that class (see helpers.ts's valueClassKey).
// The shape side (shui:shapesGraphShape) depends on the user's shapes, so it is still validated
// at runtime - once per property shape, the shapes graph doesn't change.

export type PrecomputedModeScoring = {
  // The size of the mode's split of the scoring graph these results were computed for.
  size: number;
  // The value-only data graph shapes, as termKey gives them.
  shapes: string[];
  // The value classes, as valueClassKey gives them.
  classes: string[];
  // Per shape, one character per class: "1" conforms, "0" doesn't, "-" not computed (no value of
  // that class was tried, or the shape doesn't tell that class apart).
  results: string[];
};

export type PrecomputedScoring = {
  // The size of the combined scoring graph of the bundled widgets.
  size: number;
  modes: Record<WidgetMode, PrecomputedModeScoring>;
};

/**
 * Applies `precomputed` to the combined scoring graph of the bundled widgets - only call it with
 * that graph and the very `widgets` it was built from. Each mode's split is marked as validated
 * and its value-only results are seeded; a graph whose size differs from what was precomputed is
 * left alone, so it is validated and scored at runtime as usual.
 */
export function applyPrecomputedScoring(
  combined: RdfStore,
  widgets: Widgets,
  precomputed: PrecomputedScoring,
): void {
  if (combined.size !== precomputed.size) return;
  for (const mode of MODES) {
    const graph = scoringGraphFor(combined, widgets, mode);
    const data = precomputed.modes[mode];
    if (!data || graph.size !== data.size) continue;
    markMatchersValid(graph);
    seedValueOnlyResults(graph, decodeResults(data));
  }
}

function decodeResults({ shapes, classes, results }: PrecomputedModeScoring): Map<string, boolean> {
  const decoded = new Map<string, boolean>();
  shapes.forEach((shape, shapeIndex) => {
    const row = results[shapeIndex]!;
    classes.forEach((valueClass, classIndex) => {
      const result = row[classIndex];
      if (result === "1" || result === "0") decoded.set(`${valueClass}-${shape}`, result === "1");
    });
  });
  return decoded;
}
