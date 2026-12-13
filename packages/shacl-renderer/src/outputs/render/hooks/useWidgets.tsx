import type { Term } from "@rdfjs/types";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { termKey } from "@/helpers/termKey.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import {
  getWidgetComponent,
  getWidgetMeta,
  widgetModeForEnvironment,
  widgetModeForPredicate,
} from "@/widgets/registry.ts";
import type { WidgetComponent, WidgetMeta } from "@/widgets/types.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { noRefetch } from "@/helpers/noRefetch.ts";
import { defaultWidgetReporter } from "@/scoring/report.ts";

/**
 * Resolves the highest-scoring widget component for a property, per the environment's
 * scoresGraph and mode, for offering alternatives (SHACL UI 5): implemented widgets only, one entry
 * per widget. Facet mode offers no alternatives, so it never resolves one.
 *
 * `valueNode` additionally scores the property's actual value against each rule's
 * shui:dataGraphShape (e.g. picking a different widget for a URL than for plain text sharing the
 * same property) - omit it to score on the property shape(s) alone.
 *
 * Mode is derived from `widgetPredicate` exactly like useWidget does (see its doc comment), and the
 * predicate itself is part of the query key - so the candidate list always comes from the same
 * pool, and the same cache namespace, as the widget useWidget picked for this very call.
 */
export function useWidgets(
  widgetPredicate: Term,
  property: PropertyUIElement,
  valueNode?: Term,
): {
  Widget: WidgetComponent;
  iri: Term;
  meta: WidgetMeta | undefined;
  score: number;
}[] {
  const { mode: environmentMode, onWidgetReport } = useEnvironment();
  const mode = widgetModeForPredicate(widgetPredicate) ?? widgetModeForEnvironment(environmentMode);

  const { data: widgets } = useQuery({
    queryKey: [
      "widgets",
      mode,
      termKey(widgetPredicate),
      property.propertyShapes.map((shape) => shape.value),
      valueNode ? termKey(valueNode) : "no-object",
    ],
    queryFn: async () => {
      const results = await property.widgets({ widgetPredicate, valueNode });
      // SHACL UI 4.1: a widget this renderer doesn't implement is never offered, and is reported.
      const report = onWidgetReport ?? defaultWidgetReporter;
      return results.filter((result) => {
        if (getWidgetComponent(mode, result.widget, property.widgetRegistry)) return true;
        report({
          kind: "unimplemented-widget",
          mode,
          widget: result.widget,
          widgetScore: result.widgetScore,
          shapes: property.propertyShapes,
          focusNode: valueNode,
        });
        return false;
      });
    },
    placeholderData: keepPreviousData,
    ...noRefetch,
  });

  if (!widgets || mode === "facet") return [];

  const seen = new Set<string>();
  return (
    widgets
      // A widget can have several WidgetScores that all match the same property at once (e.g.
      // TextFieldEditor scoring both on shui:isString and shui:hasDatatypeStringConstraint), so the
      // same widget IRI can appear more than once here - keep only its highest-scoring entry, which
      // is the first one since score() already yields in descending-score order (SHACL UI 5's
      // post-processing step).
      .filter(({ widget }) => (seen.has(widget.value) ? false : (seen.add(widget.value), true)))
      .map(({ widget, score }) => ({
        // mode is never "facet" here (see the early return above) - registry.ts's own doc comment
        // on getWidgetComponent says this union is the caller's to narrow, same as useWidget's `as T`.
        Widget: getWidgetComponent(mode, widget, property.widgetRegistry) as WidgetComponent,
        meta: getWidgetMeta(widget, property.widgetRegistry),
        iri: widget,
        score,
      }))
  );
}
