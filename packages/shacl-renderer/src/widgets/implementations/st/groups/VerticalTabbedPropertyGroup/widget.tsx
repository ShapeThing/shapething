import { lazy, Suspense, useContext } from "react";
import { useAllowedUrls } from "@/helpers/requestGuard.ts";
import type { Term } from "@rdfjs/types";
import clsx from "clsx";
import EditUIElementChildren from "@/outputs/render/modes/edit/UIElementChildren.tsx";
import ViewUIElementChildren from "@/outputs/render/modes/view/UIElementChildren.tsx";
import { verticalTabbedPropertyGroupContext } from "@/outputs/render/contexts/verticalTabbedPropertyGroupContext.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import {
  verticalTabbedGroupPanelId,
  verticalTabbedGroupTabId,
} from "@/structure/verticalTabbedGroups.ts";
import { iconifyDatatype } from "@/helpers/namespaces.ts";
import type { GroupUIElement } from "@/structure/GroupUIElement.ts";
import { elementKey } from "@/structure/elementKey.ts";
import TabErrorMark from "@/outputs/render/components/TabErrorMark/index.tsx";
import { useElementsWithViolations } from "@/outputs/render/hooks/useElementsWithViolations.tsx";
import type { GroupWidgetProps } from "@/widgets/types.ts";
import "./style.css";

const NO_TABS: readonly GroupUIElement[] = [];

// st:icon is either a literal typed with the iconifyDatatype sentinel (an Iconify icon name, e.g.
// "mdi:home" - same convention as IconifyEditor/IconifyViewer) or anything else, treated as an
// image IRI/URL. There's no separate score.ttl-driven widget choice here (groups aren't scored,
// see registry.ts's getGroupWidget) - the tab nav itself picks between @iconify/react's <Icon/>
// and a plain <img> per tab, directly off each tab's own GroupUIElement.icon().
function isIconifyIconTerm(term: Term): boolean {
  return term.termType === "Literal" && term.datatype.equals(iconifyDatatype);
}

// Groups load eagerly (see registry.ts), so @iconify/react is pulled in only once a tab actually
// has an Iconify icon. Iconify fetches the icon's own data asynchronously anyway, so an icon slot
// already starts out empty - the fallback just keeps it that way a moment longer.
const Icon = lazy(() =>
  import("@/helpers/iconify.ts").then((module) => ({ default: module.Icon })),
);

function TabIcon({ tab }: { tab: GroupUIElement }) {
  const icon = tab.icon();
  // An image icon only once its origin is allowed, with enableExternalRequestApproval
  // (helpers/requestGuard.ts).
  const imageAllowed = useAllowedUrls(icon && !isIconifyIconTerm(icon) ? icon.value : undefined);
  if (!icon) return null;
  return isIconifyIconTerm(icon) ? (
    <Suspense fallback={<span className="st-vertical-tabbed-group-nav__icon" aria-hidden="true" />}>
      <Icon icon={icon.value} className="st-vertical-tabbed-group-nav__icon" aria-hidden="true" />
    </Suspense>
  ) : imageAllowed ? (
    <img className="st-vertical-tabbed-group-nav__icon" src={icon.value} alt="" />
  ) : (
    <span className="st-vertical-tabbed-group-nav__icon" aria-hidden="true" />
  );
}

// st:color here is a blank node carrying st:hue/st:saturation/st:lightness sibling triples (see
// GroupUIElement.color()) - resolved to a hex string once there, so this only has to hand it
// straight to a swatch's own background-color.
function TabColorSwatch({ tab }: { tab: GroupUIElement }) {
  const color = tab.color();
  if (!color) return null;
  return (
    <span
      className="st-vertical-tabbed-group-nav__color-swatch"
      style={{ backgroundColor: color }}
      aria-hidden="true"
    />
  );
}

/**
 * Drupal-style "vertical tabs": a column of tab buttons on the left (each optionally carrying its
 * own st:icon), the active tab's fields in a panel to the right. Unlike st:TabbedPropertyGroup -
 * whose nav and panel are stacked blocks that can afford to render from two different sibling
 * widget instances at two different points in the sibling sequence (see TabbedPropertyGroup) -
 * this layout needs the nav and the active panel to be literal DOM siblings inside one flex row,
 * so the whole nav+panel pair is rendered by a single instance: the first tab (lowest sh:order),
 * same as Tabbed picks for its own nav. Every other sibling tab's own widget instance renders
 * null - it still exists (so its GroupUIElement is discoverable via context/VerticalTabbedProperty
 * GroupFamily), it just never renders its own children directly; the first tab's instance pulls
 * whichever tab is active from `tabs` (shared via context) and renders that tab's own
 * label/description/children instead.
 */
export default function VerticalTabbedPropertyGroup({ group }: GroupWidgetProps) {
  const { mode } = useEnvironment();
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const { tabs, activeTabIri, setActiveTabIri } = useContext(verticalTabbedPropertyGroupContext);
  // Groups are selected by direct rdf:type match, with no separate edit/view registration (see
  // getGroupWidget) - so the one registered component has to pick which mode's UIElementChildren
  // recurses into its own children, rather than always hard-coding edit's.
  const UIElementChildren = mode === "view" ? ViewUIElementChildren : EditUIElementChildren;

  // Only the first tab renders the nav.
  const isFirstTab = tabs[0]?.node.equals(group.node) ?? false;
  const withErrors = useElementsWithViolations(isFirstTab ? tabs : NO_TABS);
  if (!isFirstTab) return null;

  const activeTab = tabs.find((tab) => tab.node.equals(activeTabIri)) ?? tabs[0];

  return (
    <div className={clsx("st-vertical-tabbed-group", group.cssClass())} data-iri={group.node.value}>
      <div className="st-vertical-tabbed-group-nav" role="tablist" aria-orientation="vertical">
        {tabs.map((tab) => {
          const active = tab.node.equals(activeTab.node);
          const hasErrors = withErrors.has(elementKey(tab));
          const description = tab.description([activeInterfaceLanguage]);
          return (
            <button
              key={tab.node.value}
              type="button"
              role="tab"
              id={verticalTabbedGroupTabId(tab.node)}
              aria-selected={active}
              data-severity={hasErrors ? "Violation" : undefined}
              aria-controls={verticalTabbedGroupPanelId(tab.node)}
              className={clsx(
                "st-button",
                "st-vertical-tabbed-group-nav__tab",
                active && "st-button--primary",
              )}
              onClick={(event) => {
                setActiveTabIri(tab.node);
                // On a narrow screen the tabs are a row that scrolls (style.css): to where the tab snaps,
                // as from just far enough to show it whole the row would snap back.
                event.currentTarget.scrollIntoView({ block: "nearest", inline: "start" });
              }}
            >
              <TabColorSwatch tab={tab} />
              <TabIcon tab={tab} />
              <span className="st-vertical-tabbed-group-nav__label">
                {tab.label([activeInterfaceLanguage]) ?? tab.node.value}
                {description && <p className="st-property-group__description">{description}</p>}
              </span>
              {hasErrors && <TabErrorMark />}
            </button>
          );
        })}
      </div>
      <div
        className="st-property-group st-vertical-tabbed-group__panel"
        role="tabpanel"
        id={verticalTabbedGroupPanelId(activeTab.node)}
        aria-labelledby={verticalTabbedGroupTabId(activeTab.node)}
        data-iri={activeTab.node.value}
      >
        <div className="st-property-group__body">
          <UIElementChildren key={activeTab.node.value} elements={activeTab.children} />
        </div>
      </div>
    </div>
  );
}
