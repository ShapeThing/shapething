import { RdfStore } from "rdf-stores";
import type { Preprocessor } from "@/preprocess/index.ts";
import { getCombinedScoringGraph } from "@/widgets/registry.ts";
import type { Widgets } from "@/widgets/types.ts";
import { splitScoringGraph } from "@/scoring/split.ts";
import { defaultWidgetReporter } from "@/scoring/report.ts";

// Callers only need to supply scoresGraph explicitly when they want to override the built-in
// shui/st widget scoring rules - otherwise it's derived from the environment's own (bundled or
// custom, see resolveWidgets) editors, viewers and facets.
//
// Either way it is then split into one scoring graph per mode (see scoring/split.ts): SHACL UI's
// matchers name their widget with shui:widget alone, so a graph that describes editors and
// viewers together would rank them against each other. scoresGraph itself stays the combined
// graph (widget labels are read from it, see resolution/label.ts); each PropertyUIElement scores
// against its mode's split of it - the same memoized stores as scoresGraphs here.
export const resolveScoresGraph: Preprocessor = async (environment) => {
  const widgets = environment.widgets as Widgets;
  const scoresGraph =
    environment.scoresGraph instanceof RdfStore && environment.scoresGraph.size > 0
      ? environment.scoresGraph
      : await getCombinedScoringGraph(widgets);

  const { graphs, untyped } = splitScoringGraph(scoresGraph, widgets);
  const report = environment.onWidgetReport ?? defaultWidgetReporter;
  for (const { matcher, widget } of untyped) report({ kind: "untyped-widget", matcher, widget });

  return { ...environment, scoresGraph, scoresGraphs: graphs };
};
