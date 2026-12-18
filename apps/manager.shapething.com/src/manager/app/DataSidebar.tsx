import { Localized, useLocalization } from "@fluent/react";
import { localName } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import {
  Suspense,
  use,
  useEffect,
  useId,
  useState,
  type AnimationEvent,
  type MouseEvent,
} from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { facetShapeOf, filterPattern } from "../hierarchy/facetShape.ts";
import { parseFilterShape, serializeFilterShape } from "../hierarchy/filterStorage.ts";
import { HierarchyFacets } from "../hierarchy/HierarchyFacets.tsx";
import { HierarchyGraph } from "../hierarchy/HierarchyGraph.tsx";
import { HierarchyTree } from "../hierarchy/HierarchyTree.tsx";
import { NEW_RESOURCE_PATH, resourcePath } from "../hierarchy/ResourcePage.tsx";
import type { Hierarchy } from "../hierarchy/roles.ts";
import { hierarchiesOfShapes, useShapesGraphs } from "../hierarchy/shapesGraphs.ts";
import { CreateButton } from "./edit/CreateButton.tsx";
import { GraphLensTabs } from "./graphLens.tsx";
import { SidebarHeader } from "./NamedGraphPage.tsx";
import { SaveButton } from "./SaveButton.tsx";
import { useTermLabel } from "./termLabel.ts";
import {
  SidebarIcon,
  useStoredChoice,
  views,
  viewValues,
  expansionValues,
  type View,
} from "./Sidebar.tsx";
import { SidebarResizer } from "./SidebarResizer.tsx";
import { useStored } from "./storage.ts";

// The sidebar of a data graph: its data in the hierarchy its shapes graphs describe with property
// roles (st:ParentRole, st:ChildRole, st:RootRole), such as SKOS concepts by skos:broader, below
// the filters its st:FacetRole property shapes make. Two views of the same hierarchy: the tree, and
// a graph built from it (HierarchyGraph), which can also open over the page, as the data model's
// graph does. Without a parent or child role there is no hierarchy: the shapes' target classes show
// as one flat list, and only the tree.
export function DataSidebar({ onCollapse }: { onCollapse: () => void }) {
  // The lens is named after the data graph itself: its label, or plain Data when it declares none.
  const { dataModelIRI } = useDataModel();
  const termLabel = useTermLabel();
  const { l10n } = useLocalization();
  const [view, setView] = useStoredChoice("st-data-sidebar-view", viewValues);
  // Collapsing or expanding, the graph lies over the page at its full width while a clip edge moves
  // between the sidebar's width and the page's (layout.css).
  const [expansion, setExpansion] = useStoredChoice("st-data-sidebar-expansion", expansionValues);
  const expanded = expansion === "expanded";
  // Whether the sidebar shows a flat list (no parent or child role, so no graph): until the
  // hierarchies load, it is assumed, so a remembered expanded graph is not opened on one.
  const [flat, setFlat] = useState(true);
  const [moving, setMoving] = useState<"collapse" | "expand">();
  const expandGraph = (to: "expanded" | "collapsed") => {
    if (to === "collapsed") setExpansion("collapsed");
    setMoving(to === "expanded" ? "expand" : "collapse");
  };
  const moved = (event: AnimationEvent) => {
    if (event.target !== event.currentTarget) return;
    if (moving === "expand") setExpansion("expanded");
    setMoving(undefined);
  };
  // A resource clicked in the expanded graph opens its page: the graph steps aside for it.
  const collapseOnOpen = (event: MouseEvent) => {
    if (expanded && (event.target as Element).closest(".st-graph__node a")) {
      expandGraph("collapsed");
    }
  };
  return (
    <aside
      className={[
        "st-manager__sidebar",
        !flat && view === "graph" && expanded && "is-graph-expanded",
        !flat && view === "graph" && moving && `is-graph-moving is-graph-moving--${moving}`,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="st-manager__sidebar-top">
        <SidebarHeader />
        <GraphLensTabs />
        <div className="st-manager__filter">
          <div className="st-manager__filter-search">
            <span className="st-manager__lens-title" title={dataModelIRI.value}>
              {termLabel(dataModelIRI, l10n.getString("data-sidebar-title"))}
            </span>
            <Localized id="sidebar-collapse" attrs={{ "aria-label": true, title: true }}>
              <button
                type="button"
                className="st-manager__icon-button"
                aria-expanded="true"
                onClick={onCollapse}
              >
                <SidebarIcon />
              </button>
            </Localized>
          </div>
        </div>
      </div>
      <Suspense
        fallback={
          <p className="st-manager__lens-empty">
            <Localized id="loading" />
          </p>
        }
      >
        <Hierarchies
          view={view}
          setView={setView}
          expanded={expanded}
          expandGraph={expandGraph}
          moving={moving}
          moved={moved}
          collapseOnOpen={collapseOnOpen}
          onFlat={setFlat}
        />
      </Suspense>
      <SidebarResizer />
    </aside>
  );
}

function Hierarchies({
  view,
  setView,
  expanded,
  expandGraph,
  moving,
  moved,
  collapseOnOpen,
  onFlat,
}: {
  view: View;
  setView: (value: View) => void;
  expanded: boolean;
  expandGraph: (to: "expanded" | "collapsed") => void;
  moving: "collapse" | "expand" | undefined;
  moved: (event: AnimationEvent) => void;
  collapseOnOpen: (event: MouseEvent) => void;
  onFlat: (flat: boolean) => void;
}) {
  const shapes = useShapesGraphs();
  const store = shapes && use(shapes);
  const [hierarchy] = store ? hierarchiesOfShapes(store) : [];
  const { store: data } = useDataModel();
  // Without a parent or child role there is no graph to draw: one flat Resources list, no tabs.
  const flat = hierarchy?.up === undefined;
  // What the facets make: the tree shows only what it lets through. Kept per browser and data model
  // (storage.ts), so a reload reopens the same narrowing instead of the facets starting empty.
  const [filterShape, setFilterShape] = useStored(
    "st-data-sidebar-filters",
    parseFilterShape,
    serializeFilterShape,
  );
  // The value the facets first mount with, for the renderer to seed its own shape from once: later
  // changes flow back through onChange, never into this snapshot.
  const [restoredFilter] = useState(filterShape);
  const id = useId();
  // The sidebar outside needs to know: an expanded graph over a flat list would hide the page.
  useEffect(() => onFlat(flat), [flat, onFlat]);
  if (!hierarchy) {
    return (
      <p className="st-manager__lens-empty">
        <Localized id={store ? "data-sidebar-no-hierarchy" : "data-sidebar-no-shapes"} />
      </p>
    );
  }
  const facetShape = facetShapeOf(store!, data, hierarchy);
  const filter = filterPattern(filterShape, store!, data);
  return (
    <>
      <HierarchyFacets
        facetShape={facetShape}
        restoredFilter={restoredFilter}
        onChange={setFilterShape}
      />
      {/* A flat list alone is no choice: the tabs are there whenever there is a hierarchy to show. */}
      {!flat && (
        <div className="st-manager__sidebar-tabs">
          <nav className="st-section__tabs" role="tablist">
            {views.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="tab"
                id={`${id}-${value}`}
                aria-controls={`${id}-panel`}
                aria-selected={view === value}
                onClick={() => setView(value)}
              >
                <Localized id={label} />
              </button>
            ))}
          </nav>
        </div>
      )}
      {flat || view === "hierarchy" ? (
        <div
          id={`${id}-panel`}
          role={flat ? undefined : "tabpanel"}
          aria-labelledby={flat ? undefined : `${id}-${view}`}
          className="st-hierarchy-panel"
        >
          <div className="st-manager__section-header st-hierarchy__header">
            <h3>
              <Localized id="sidebar-resources" />
            </h3>
            <div className="st-manager__section-actions">
              <NewResourceButton hierarchy={hierarchy} shapesGraph={store!} />
            </div>
          </div>
          <HierarchyTree hierarchy={hierarchy} filter={filter} />
        </div>
      ) : (
        <div
          id={`${id}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-${view}`}
          className="st-manager__graph-panel"
          onClickCapture={collapseOnOpen}
          onAnimationEnd={moved}
        >
          {/* The tabs and filters stay while the graph and its layout load. */}
          <Suspense
            fallback={
              <p className="st-manager__lens-empty">
                <Localized id="loading" />
              </p>
            }
          >
            <HierarchyGraph hierarchy={hierarchy} filter={filter} moving={!!moving} />
          </Suspense>
          {/* The page, with its save button, is hidden behind the expanded graph: the graph has it. */}
          {expanded && !moving && (
            <div className="st-manager__graph-save">
              <SaveButton />
            </div>
          )}
          <Localized
            id={expanded ? "graph-collapse" : "graph-expand"}
            attrs={{ title: true, "aria-label": true }}
          >
            <button
              type="button"
              className="st-manager__icon-button st-manager__graph-expand"
              aria-expanded={expanded}
              onClick={() => expandGraph(expanded ? "collapsed" : "expanded")}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d={expanded ? "M15 6l-6 6l6 6" : "M9 6l6 6l-6 6"} />
              </svg>
            </button>
          </Localized>
        </div>
      )}
    </>
  );
}

// A new resource of the data graph, like the data model's own New class and New shape: minted in
// the data graph's namespace, typed as the hierarchy's class (a concept, say), edited through the
// data graph's shapes graphs, and opened once the form is submitted.
function NewResourceButton({
  hierarchy,
  shapesGraph,
}: {
  hierarchy: Hierarchy;
  shapesGraph: RdfStore;
}) {
  const cls = hierarchy.classes[0];
  if (!cls) return null;
  return (
    <CreateButton
      shapesGraph={shapesGraph}
      label="new-resource"
      kind={(localName(cls) ?? "resource").replace(/[^\w-]/g, "").toLowerCase() || "resource"}
      type={cls}
      path={NEW_RESOURCE_PATH}
      back="/"
      to={resourcePath}
    />
  );
}
