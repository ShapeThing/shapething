import type { NamedNode, Term } from "@rdfjs/types";
import type { WidgetMode } from "@/widgets/lookup.ts";

/**
 * What widget selection reports to the application (SHACL UI 4.1 and 5): the cases where the
 * scoring system or a shape's pinned widget could not give the widget a renderer would expect.
 * How a report is handled or shown is up to the application, through Environment.onWidgetReport.
 *
 * - unimplemented-widget: a widget matched (and was accepted), but this renderer doesn't implement
 *   it, so it was skipped.
 * - no-widget: no implemented widget matched at all.
 * - pinned-widget-unavailable: the shape pins a widget (shui:editor, shui:viewer or st:facet) that
 *   can't be used for this value - not implemented, or rejected by its shui:WidgetAcceptMatcher -
 *   so the scoring system picked one instead.
 * - invalid-pinned-widget: the shape pins more than one widget for the mode (possible when several
 *   property shapes share one path), or a value that isn't an IRI; the pin is ignored.
 * - untyped-widget: a widget matcher in the scoring graph names a widget that is neither typed
 *   shui:Editor, shui:Viewer or st:Facet nor registered in the widget set, so no mode's scoring
 *   graph includes it (see scoring/split.ts).
 */
export type WidgetReport =
  | {
      kind: "unimplemented-widget";
      mode: WidgetMode;
      widget: NamedNode;
      widgetScore: Term;
      shapes: Term[];
      focusNode?: Term;
    }
  | { kind: "no-widget"; mode: WidgetMode; shapes: Term[]; focusNode?: Term }
  | {
      kind: "pinned-widget-unavailable";
      mode: WidgetMode;
      widget: NamedNode;
      reason: "not-implemented" | "not-accepted";
      shapes: Term[];
      focusNode?: Term;
    }
  | {
      kind: "invalid-pinned-widget";
      mode: WidgetMode;
      values: Term[];
      shapes: Term[];
    }
  | { kind: "untyped-widget"; matcher: Term; widget: Term };

export type WidgetReporter = (report: WidgetReport) => void;

const reported = new Set<string>();

function reportKey(report: WidgetReport): string {
  const shapes = "shapes" in report ? report.shapes.map((shape) => shape.value).join(",") : "";
  const widget = "widget" in report ? report.widget.value : "";
  return `${report.kind} ${"mode" in report ? report.mode : ""} ${shapes} ${widget}`;
}

/**
 * The reporter used when the application gives none: each distinct report once (widget queries
 * re-run often), on the console. A missing widget is often expected - most properties have no
 * facet - so no-widget goes to console.debug; the rest point at a configuration problem.
 */
export const defaultWidgetReporter: WidgetReporter = (report) => {
  const key = reportKey(report);
  if (reported.has(key)) return;
  reported.add(key);
  const log = report.kind === "no-widget" ? console.debug : console.warn;
  log(`[shacl-renderer] widget selection: ${report.kind}`, report);
};
