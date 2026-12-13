import type { Term } from "@rdfjs/types";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { scoringValueKey } from "@/scoring/helpers.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import {
  getWidgetComponent,
  getWidgetMeta,
  widgetModeForEnvironment,
  widgetModeForPredicate,
  type WidgetMode,
} from "@/widgets/registry.ts";
import type { FacetWidgetComponent, WidgetComponent, WidgetMeta } from "@/widgets/types.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { noRefetch } from "@/helpers/noRefetch.ts";
import { preloadWidget } from "@/widgets/lazyWidget.ts";
import type { WidgetReporter } from "@/scoring/report.ts";

/**
 * What the widget query is keyed by for a value: a stand-in that scores the same as the value (see
 * scoringValueKey), so a property's values share one scoring - in a list, every row's name is a
 * string and gets the same widget. A value scored as no value (see scoredValueNode) is keyed so.
 */
function widgetValueKey(property: PropertyUIElement, widgetPredicate: Term, valueNode?: Term) {
  if (!valueNode) return "no-object";
  const scored = property.scoredValueNode(widgetPredicate, valueNode);
  return scored
    ? scoringValueKey(scored, property.scoringGraph(widgetPredicate), property.dataGraph)
    : "unscored";
}

/**
 * The query behind useWidget - also run (via queryClient.fetchQuery: same key, same cache entry)
 * by useSlotResolution, which composes it with branch detection into a single query.
 */
export function widgetQueryOptions(
  mode: WidgetMode,
  widgetPredicate: Term,
  property: PropertyUIElement,
  valueNode?: Term,
  report?: WidgetReporter,
) {
  return {
    queryKey: [
      "widget",
      mode,
      property.propertyShapes.map((shape) => shape.value),
      widgetValueKey(property, widgetPredicate, valueNode),
    ],
    // react-query treats a resolved `undefined` as an error ("Query data cannot be undefined"),
    // so the no-match case is represented as `null` instead.
    queryFn: async (): Promise<Term | null> => {
      const widget = await property.widget({
        widgetPredicate,
        valueNode,
        report,
      });
      // The picked widget's code is loaded before this resolves (see widgets/lazyWidget.ts), so
      // the slot rendering it never suspends - and every value's download runs in parallel.
      if (widget) await preloadWidget(getWidgetComponent(mode, widget, property.widgetRegistry));
      return widget ?? null;
    },
    ...noRefetch,
  };
}

/**
 * Resolves the highest-scoring widget component for a property, per the environment's
 * scoresGraph and mode (edit/view/facet all score the same way - see scoring/score.ts).
 *
 * `valueNode` additionally scores the property's actual value against each rule's
 * shui:dataGraphShape (e.g. picking a different widget for a URL than for plain text sharing the
 * same property) - omit it to score on the property shape(s) alone. Facet mode never has a single
 * value to pass here (see modes/facet/facetData.tsx) - it always scores on the property shape(s)
 * alone.
 *
 * `T` lets a facet-mode caller narrow `Widget`'s type to `FacetWidgetComponent` instead of the
 * default `WidgetComponent` (edit/view's shape), since which one `mode` actually resolves to isn't
 * something registry.ts's return type alone can express - see TypeSelector/FacetPropertyComponent.
 *
 * The mode used for both the query key and component-pool lookup is derived from `widgetPredicate`
 * itself (via widgetModeForPredicate), not read off the ambient Environment - every existing call
 * site already passes a predicate matching its own render tree's mode 1:1 (edit -> shui:editor,
 * view -> shui:viewer, facet -> st:facet), so this changes nothing for them. It's what lets edit
 * mode's WidgetSlot resolve a real shui:viewer widget for a read-only value while
 * Environment.mode stays "edit" - it gets `mode === "view"` here automatically, and a distinct
 * query-key namespace from the property's normal editor-widget query for the very same value.
 */
export function useWidget<T extends WidgetComponent | FacetWidgetComponent = WidgetComponent>(
  widgetPredicate: Term,
  property: PropertyUIElement,
  valueNode?: Term,
):
  | {
      Widget: T;
      iri: Term;
      meta: WidgetMeta | undefined;
      // True while `Widget` is still the previous query key's result (via keepPreviousData),
      // shown to avoid unmounting the widget on every keystroke - callers that need to react to
      // the resolved widget actually changing (e.g. an sh:or branch switch) should wait for this
      // to go false rather than trusting `Widget` the instant it changes.
      isPlaceholderData: boolean;
    }
  | undefined {
  const { mode: environmentMode, onWidgetReport } = useEnvironment();
  const mode = widgetModeForPredicate(widgetPredicate) ?? widgetModeForEnvironment(environmentMode);

  const { data: widget, isPlaceholderData } = useQuery({
    ...widgetQueryOptions(mode, widgetPredicate, property, valueNode, onWidgetReport),
    placeholderData: keepPreviousData,
  });

  if (!widget || widget.termType !== "NamedNode") return undefined;
  return {
    Widget: getWidgetComponent(mode, widget, property.widgetRegistry) as T,
    meta: getWidgetMeta(widget, property.widgetRegistry),
    iri: widget,
    isPlaceholderData,
  };
}
