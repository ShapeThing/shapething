import type { NamedNode, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { rdf, shui, st } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import { categoryFor, type WidgetMode } from "@/widgets/lookup.ts";
import type { Widgets } from "@/widgets/types.ts";

/**
 * SHACL UI's widget matchers name their widget through shui:widget alone - nothing in a matcher
 * says whether its widget edits, views or filters. The score function then simply ranks every
 * matcher in the scoring graph it is given. So each mode gets a scoring graph of its own: the
 * matchers of that mode's widgets, plus everything that isn't a matcher (the shapes they
 * reference, widget labels). Running the spec's score function on such a graph is exactly
 * running it on a scoring graph that only describes that mode's widgets.
 *
 * A widget's mode comes from its rdf:type in the scoring graph (shui:Editor, shui:Viewer,
 * st:Facet) or, when it has none there, from the widget set category it is registered in - so a
 * custom widget whose score.ttl doesn't type it still lands in the right graph, and a widget the
 * renderer doesn't implement (only typed) still does too, where the score function can match it
 * and widget selection reports it. Done once in preprocessing (preprocess/scoresGraph.ts) and
 * memoized per graph and widget set, so every PropertyUIElement on the same scoresGraph reads the
 * same split stores (and the ShaclEngine compiled for each, see validation/validate.ts).
 */
export type ScoringGraphs = Record<WidgetMode, RdfStore>;

const MODE_TYPES: Record<WidgetMode, NamedNode> = {
  edit: shui("Editor"),
  view: shui("Viewer"),
  facet: st("Facet"),
};
export const MODES = Object.keys(MODE_TYPES) as WidgetMode[];

export type SplitScoringGraph = {
  graphs: ScoringGraphs;
  // Matchers whose widget has no mode: neither typed nor registered. Left out of every graph.
  untyped: { matcher: Term; widget: Term }[];
};

const splitCache = new WeakMap<
  RdfStore,
  WeakMap<Widgets, { size: number; split: SplitScoringGraph }>
>();

export function splitScoringGraph(scoringGraph: RdfStore, widgets: Widgets): SplitScoringGraph {
  let byWidgets = splitCache.get(scoringGraph);
  if (!byWidgets) splitCache.set(scoringGraph, (byWidgets = new WeakMap()));
  const cached = byWidgets.get(widgets);
  if (cached && cached.size === scoringGraph.size) return cached.split;
  const split = computeSplit(scoringGraph, widgets);
  byWidgets.set(widgets, { size: scoringGraph.size, split });
  return split;
}

/** The scoring graph for one mode - see splitScoringGraph. */
export function scoringGraphFor(
  scoringGraph: RdfStore,
  widgets: Widgets,
  mode: WidgetMode,
): RdfStore {
  return splitScoringGraph(scoringGraph, widgets).graphs[mode];
}

function computeSplit(scoringGraph: RdfStore, widgets: Widgets): SplitScoringGraph {
  const registered = new Map<string, WidgetMode[]>();
  for (const mode of MODES) {
    for (const entry of Object.values(categoryFor(mode, widgets))) {
      registered.set(entry.widget.value, [...(registered.get(entry.widget.value) ?? []), mode]);
    }
  }

  const modesOf = (widget: Term): WidgetMode[] => {
    const typed = MODES.filter(
      (mode) => scoringGraph.getQuads(widget, rdf("type"), MODE_TYPES[mode]).length > 0,
    );
    return typed.length ? typed : (registered.get(widget.value) ?? []);
  };

  // Which modes each matcher belongs to. A matcher without exactly one widget is malformed: it
  // goes into every graph, so the score function's matcher validation reports it whichever mode
  // is scored, instead of it silently disappearing here.
  const matcherModes = new Map<string, WidgetMode[]>();
  const untyped: SplitScoringGraph["untyped"] = [];
  for (const type of [shui("WidgetScore"), shui("WidgetAcceptMatcher")]) {
    for (const { subject: matcher } of scoringGraph.getQuads(null, rdf("type"), type)) {
      const widgetQuads = scoringGraph.getQuads(matcher, shui("widget"));
      if (widgetQuads.length !== 1) {
        matcherModes.set(termKey(matcher), MODES);
        continue;
      }
      const widget = widgetQuads[0].object;
      const modes = modesOf(widget);
      if (!modes.length) untyped.push({ matcher, widget });
      matcherModes.set(termKey(matcher), modes);
    }
  }

  const graphs = Object.fromEntries(
    MODES.map((mode) => [mode, RdfStore.createDefault()]),
  ) as ScoringGraphs;
  for (const quad of scoringGraph.getQuads()) {
    const modes = matcherModes.get(termKey(quad.subject)) ?? MODES;
    for (const mode of modes) graphs[mode].addQuad(quad);
  }

  return { graphs, untyped };
}
