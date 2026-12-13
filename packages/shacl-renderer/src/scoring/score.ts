import type { NamedNode, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { termKey } from "@/helpers/termKey.ts";
import {
  acceptMatchers,
  allValid,
  orderedWidgetScores,
  type MatcherShapes,
} from "@/scoring/helpers.ts";
import { defaultWidgetReporter, type WidgetReporter } from "@/scoring/report.ts";
import { validateMatchers } from "@/scoring/validateMatchers.ts";
import { pinPredicateFor, type WidgetMode } from "@/widgets/lookup.ts";

// The scoring system of SHACL UI 4 (score, accept and matcher functions) and the widget selection
// of SHACL UI 5 (select). Which widgets are ranked is decided by the scoring graph alone - one per
// mode, see split.ts - so these functions take no mode of their own, except select(), which needs
// it to read the shape's pinned widget.

export type ScoreInputs = {
  // The node to validate in the instance data. Omit to score on the shape alone.
  focusNode?: Term;
  // The RDF graph containing the focus node. This is the instance data.
  dataGraph: RdfStore;
  // The shape node.
  shapeNode: Term;
  // The RDF graph containing the SHACL shapes.
  shapesGraph: RdfStore;
  // The RDF graph containing the widget matchers (shui:WidgetScore and shui:WidgetAcceptMatcher).
  scoringGraph: RdfStore;
};

export type WidgetScoreResult = {
  widget: NamedNode;
  widgetScore: Term;
  score: number;
};

// SHACL UI 4.5.1: missing mandatory inputs raise an error.
function assertInputs(props: ScoreInputs): void {
  const missing = (["dataGraph", "shapeNode", "shapesGraph", "scoringGraph"] as const).filter(
    (key) => !props[key],
  );
  if (missing.length) {
    throw new Error(`Score function: missing mandatory input(s) ${missing.join(", ")}`);
  }
}

/**
 * The score function (SHACL UI 4.5), lazily: yields the widget results best first, evaluating the
 * matchers of each shui:WidgetScore only when the next result is asked for. The order is fixed by
 * score, widget IRI and WidgetScore IRI before anything is evaluated (see helpers.ts's
 * compareScored), so stopping early - as select() does - gives a prefix of what score() returns.
 * Rejects when the scoring graph's matchers are malformed (see validateMatchers.ts).
 */
export async function* scoreIterator(props: ScoreInputs): AsyncGenerator<WidgetScoreResult> {
  assertInputs(props);
  await validateMatchers(props.scoringGraph);

  // The accept function's answer only depends on the widget for these inputs (the spec allows
  // reusing it), and widgets commonly have several WidgetScores.
  const accepted = new Map<string, Promise<boolean>>();
  for (const entry of orderedWidgetScores(props.scoringGraph)) {
    const { widget, widgetScore, score } = entry;
    if (!(await match(props, entry))) continue;
    let isAccepted = accepted.get(widget.value);
    if (!isAccepted) accepted.set(widget.value, (isAccepted = acceptWidget(props, widget)));
    if (!(await isAccepted)) continue;
    yield { widget, widgetScore, score };
  }
}

/** The score function (SHACL UI 4.5): every matching, accepted widget result, best first. */
export async function score(props: ScoreInputs): Promise<WidgetScoreResult[]> {
  const results: WidgetScoreResult[] = [];
  for await (const result of scoreIterator(props)) results.push(result);
  return results;
}

/**
 * The matcher function (SHACL UI 4.4). A matcher with more than one shui:shapesGraphShape or
 * shui:dataGraphShape value - which the spec leaves open - matches when all of them conform.
 */
async function match(
  { focusNode, dataGraph, shapeNode, shapesGraph, scoringGraph }: ScoreInputs,
  { dataGraphShapes, shapesGraphShapes }: MatcherShapes,
): Promise<boolean> {
  // Step 1.
  if (!focusNode && dataGraphShapes.length && shapesGraphShapes.length === 0) return false;

  // Steps 2-3.
  const shapeConforms = await allValid(
    {
      focusNode: shapeNode,
      targetGraph: shapesGraph,
      shapesGraph: scoringGraph,
      staticTarget: true,
    },
    shapesGraphShapes,
  );
  if (!shapeConforms) return false;

  // Step 4.
  if (!focusNode) return true;

  // Steps 5-7.
  return allValid(
    { focusNode, targetGraph: dataGraph, shapesGraph: scoringGraph },
    dataGraphShapes,
  );
}

/**
 * The accept function (SHACL UI 4.6). A widget with more than one shui:WidgetAcceptMatcher - which
 * the spec leaves open - is accepted when every one of them accepts it.
 */
export async function accept(props: ScoreInputs & { widget: Term }): Promise<boolean> {
  assertInputs(props);
  await validateMatchers(props.scoringGraph);
  return acceptWidget(props, props.widget);
}

async function acceptWidget(props: ScoreInputs, widget: Term): Promise<boolean> {
  for (const matcher of acceptMatchers(props.scoringGraph, widget)) {
    // Step 3: without a value only the shapesGraphShape is checked, so a matcher without one
    // accepts.
    if (!props.focusNode && matcher.shapesGraphShapes.length === 0) continue;
    if (!(await match(props, matcher))) return false;
  }
  return true;
}

export type SelectInputs = ScoreInputs & {
  // Which widget is being selected: an editor, a viewer or a facet. Decides which predicate a
  // shape pins its widget with (shui:editor, shui:viewer, st:facet). The scoring graph is expected
  // to be that mode's own (see split.ts).
  mode: WidgetMode;
  // Whether this renderer implements a widget for the mode.
  isImplemented: (widget: NamedNode) => boolean;
  // Where reports go (see scoring/report.ts). Defaults to the console.
  report?: WidgetReporter;
  // The shapes to name in reports. Defaults to the shape node - which can be a synthetic merge of
  // several property shapes (see PropertyUIElement.widgetShapeSource), so callers pass those.
  shapes?: Term[];
};

/**
 * Widget selection (SHACL UI 5): the shape's pinned widget when this renderer implements it and
 * it is accepted, else the best scoring widget this renderer implements. Reports a pinned widget
 * that can't be used, every better scoring widget that isn't implemented, and finding none at all.
 */
export async function select(props: SelectInputs): Promise<NamedNode | undefined> {
  const { focusNode, shapeNode, shapesGraph, mode, isImplemented } = props;
  const report = props.report ?? defaultWidgetReporter;
  const shapes = props.shapes ?? [shapeNode];

  const pins = [
    ...new Map(
      shapesGraph
        .getQuads(shapeNode, pinPredicateFor(mode))
        .map(({ object }) => [termKey(object), object]),
    ).values(),
  ];
  if (pins.length > 1 || (pins.length === 1 && pins[0].termType !== "NamedNode")) {
    report({ kind: "invalid-pinned-widget", mode, values: pins, shapes });
  } else if (pins.length === 1) {
    const pinned = pins[0] as NamedNode;
    if (!isImplemented(pinned)) {
      report({
        kind: "pinned-widget-unavailable",
        mode,
        widget: pinned,
        reason: "not-implemented",
        shapes,
        focusNode,
      });
    } else if (await accept({ ...props, widget: pinned })) {
      return pinned;
    } else {
      report({
        kind: "pinned-widget-unavailable",
        mode,
        widget: pinned,
        reason: "not-accepted",
        shapes,
        focusNode,
      });
    }
  }

  for await (const result of scoreIterator(props)) {
    if (isImplemented(result.widget)) return result.widget;
    report({
      kind: "unimplemented-widget",
      mode,
      widget: result.widget,
      widgetScore: result.widgetScore,
      shapes,
      focusNode,
    });
  }

  report({ kind: "no-widget", mode, shapes, focusNode });
  return undefined;
}
