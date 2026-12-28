import { Localized, useLocalization } from "@fluent/react";
import { localName, sh } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { Suspense, use, useEffect, useState } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { useCached } from "../data-model/storeCache.ts";
import { facetShapeOf, filterPattern, type FacetShape } from "../hierarchy/facetShape.ts";
import { HierarchyFacets } from "../hierarchy/HierarchyFacets.tsx";
import { HierarchyGraph } from "../hierarchy/HierarchyGraph.tsx";
import { HierarchyTree } from "../hierarchy/HierarchyTree.tsx";
import { NEW_RESOURCE_PATH, resourcePath } from "../hierarchy/ResourcePage.tsx";
import { countOf } from "../hierarchy/queries.ts";
import type { Hierarchy } from "../hierarchy/roles.ts";
import { hierarchiesOfShapes, useShapesGraphs } from "../hierarchy/shapesGraphs.ts";
import { filterParams, selectionCount } from "../hierarchy/filterParams.ts";
import { useUrlFilter } from "../hierarchy/urlFilter.ts";
import { CreateButton } from "./edit/CreateButton.tsx";
import { useGraphTypes } from "./graphTypes.ts";
import { NewItemButton, NewItemDialogs } from "../visualisations/NewItemButton.tsx";
import { GraphLensTabs } from "./graphLens.tsx";
import { SidebarHeader } from "./NamedGraphPage.tsx";
import { termToSegment } from "../data-model/segments.ts";
import { useTermLabel } from "./termLabel.ts";
import { SidebarIcon } from "./Sidebar.tsx";
import { FacetsResizer, SidebarResizer } from "./SidebarResizer.tsx";
import { useStored } from "./storage.ts";
import { GraphButton } from "./GraphButton.tsx";

// The hierarchy of the data graph its shapes graphs describe, and the shape of its filters, with
// whether there are any: undefined without a hierarchy. Suspends while the shapes graphs load.
function useHierarchy():
  | {
      shapesGraph: RdfStore;
      hierarchy: Hierarchy;
      facetShape: FacetShape;
      // The filters its shapes declare (st:FacetRole), not counting the text search added to them.
      facetCount: number;
      hasFacets: boolean;
    }
  | { shapesGraph: RdfStore | undefined; hierarchy: undefined } {
  const shapes = useShapesGraphs();
  const shapesGraph = shapes && use(shapes);
  const [hierarchy] = shapesGraph ? hierarchiesOfShapes(shapesGraph) : [];
  const { store: data } = useDataModel();
  if (!shapesGraph || !hierarchy) return { shapesGraph, hierarchy: undefined };
  const facetShape = facetShapeOf(shapesGraph, data, hierarchy);
  const facetCount = hierarchy.facets.length;
  // Any filter at all, the text search included: without one there are no filters to place.
  const hasFacets =
    facetShape.shapesGraph.countQuads(facetShape.nodeShape, sh("property"), null, null) > 0;
  return { shapesGraph, hierarchy, facetShape, facetCount, hasFacets };
}

// The sidebar of a data graph: its data in the hierarchy its shapes graphs describe with property
// roles (st:ParentRole, st:ChildRole, st:RootRole), such as SKOS concepts by skos:broader, and
// the filters its st:FacetRole property shapes make: in a column of their own before it
// (FacetsColumn), or above the resources, as the filters' button last left them.
// Without a parent or child role there is no hierarchy: the shapes' target classes show as one flat
// list, and there is no graph (GraphPage). Folders of saved queries have only the tree too.
export function DataSidebar({ onCollapse }: { onCollapse: () => void }) {
  // The lens is named after the data graph itself: its label, or plain Data when it declares none.
  const { dataModelIRI } = useDataModel();
  const termLabel = useTermLabel();
  const { l10n } = useLocalization();
  // Where the filters are, as last left for this data model: their own column, or above the
  // resources, which gives the page the column's room. Until moved, it depends on how many there
  // are (facetsPlaceOf).
  const [storedFacetsPlace, setFacetsPlace] = useStored(
    "st-data-sidebar-facets",
    parseFacetsPlace,
    serializeFacetsPlace,
  );
  return (
    <>
      <Suspense fallback={null}>
        <FacetsColumn storedPlace={storedFacetsPlace} onMove={setFacetsPlace} />
      </Suspense>
      <aside className="st-manager__sidebar">
        <SidebarHeader />
        <GraphLensTabs />
        <div className="st-manager__filter">
          <div className="st-manager__filter-search">
            <span className="st-manager__lens-title" title={dataModelIRI.value}>
              {termLabel(dataModelIRI, l10n.getString("data-sidebar-title"))}
            </span>
            <Suspense fallback={null}>
              <FacetsPlaceButton
                place="above"
                storedPlace={storedFacetsPlace}
                onMove={setFacetsPlace}
              />
            </Suspense>
            <Suspense fallback={null}>
              <HierarchyGraphButton />
            </Suspense>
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
        <Suspense
          fallback={
            <p className="st-manager__lens-empty">
              <Localized id="loading" />
            </p>
          }
        >
          <Hierarchies storedFacetsPlace={storedFacetsPlace} />
        </Suspense>
        <SidebarResizer />
      </aside>
    </>
  );
}

// How many selections the filters have, on the button that shows them on a narrow screen
// (PanelButtons): a button of its own, which clears them. Nothing without any.
export function ClearFiltersButton() {
  const found = useHierarchy();
  const { prefixes } = useDataModel();
  const { filterShape, clearFilter } = useUrlFilter(found.hierarchy && found.facetShape);
  if (!found.hierarchy || !filterShape) return null;
  const count = selectionCount(filterParams(filterShape, found.facetShape, prefixes));
  if (count === 0) return null;
  return (
    <Localized id="facets-clear" vars={{ count }} attrs={{ "aria-label": true, title: true }}>
      <button type="button" className="st-manager__clear-filters" onClick={clearFilter}>
        <span className="st-manager__panel-count">
          {count}
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M18 6l-12 12M6 6l12 12" />
          </svg>
        </span>
      </button>
    </Localized>
  );
}

// How many resources the filters let through, for the button that shows them on a narrow screen
// (PanelButtons). The last count stays until the next one is there. A new element for each count,
// so its glow starts again (layout.css).
export function ResourceCount() {
  const found = useHierarchy();
  const { shapesGraph, hierarchy } = found;
  const { store } = useDataModel();
  const { filterShape } = useUrlFilter(found.hierarchy && found.facetShape);
  const filter = hierarchy && filterPattern(filterShape, shapesGraph!, store);
  const [count, setCount] = useState<number>();
  useEffect(() => {
    if (!hierarchy || filter === undefined) return;
    let current = true;
    countOf(store, hierarchy, filter).then(
      (count) => current && setCount(count),
      (error) => {
        console.warn("[manager] Could not count the resources:", error);
        if (current) setCount(undefined);
      },
    );
    return () => {
      current = false;
    };
  }, [store, hierarchy, filter]);
  if (!hierarchy || count === undefined) return null;
  return (
    <span key={count} className="st-manager__panel-count">
      {count}
    </span>
  );
}

const facetsPlaces = ["column", "above"] as const;
type FacetsPlace = (typeof facetsPlaces)[number];

// Nothing stored: the place follows the number of filters.
const parseFacetsPlace = (stored: string | null): FacetsPlace | undefined =>
  facetsPlaces.find((place) => place === stored);
const serializeFacetsPlace = (place: FacetsPlace | undefined) => place ?? "";

// Where the filters are: where they were last moved to, else their own column when the shapes
// declare two or more (a column's room is worth it then), else above the resources. Undefined
// without filters.
function facetsPlaceOf(
  found: ReturnType<typeof useHierarchy>,
  stored: FacetsPlace | undefined,
): FacetsPlace | undefined {
  if (!found.hierarchy || !found.hasFacets) return undefined;
  return stored ?? (found.facetCount >= 2 ? "column" : "above");
}

// The filters of the data graph's resources, in a column of their own before the resources: room
// for a map or a range, and the resources keep the sidebar's whole height. Not there without
// filters.
function FacetsColumn({
  storedPlace,
  onMove,
}: {
  storedPlace: FacetsPlace | undefined;
  onMove: (to: FacetsPlace) => void;
}) {
  const found = useHierarchy();
  const { l10n } = useLocalization();
  if (!found.hierarchy || facetsPlaceOf(found, storedPlace) !== "column") return null;
  return (
    <aside className="st-manager__facets" aria-label={l10n.getString("facets-title")}>
      <div className="st-manager__filter">
        <div className="st-manager__filter-search">
          <span className="st-manager__lens-title">
            <Localized id="facets-title" />
          </span>
          <FacetsPlaceButton place="column" storedPlace={storedPlace} onMove={onMove} />
        </div>
      </div>
      <HierarchyFacets facetShape={found.facetShape} />
      <FacetsResizer />
    </aside>
  );
}

// Moves the filters from `place`, where this button is, to the other place: from their column to
// above the resources, or back, its title says which. Only there while the filters are at `place`.
// A funnel, as filters are drawn, apart from the sidebar's own button beside it.
function FacetsPlaceButton({
  place,
  storedPlace,
  onMove,
}: {
  place: FacetsPlace;
  storedPlace: FacetsPlace | undefined;
  onMove: (to: FacetsPlace) => void;
}) {
  const found = useHierarchy();
  if (facetsPlaceOf(found, storedPlace) !== place) return null;
  return (
    <Localized
      id={place === "column" ? "facets-move-above" : "facets-move-column"}
      attrs={{ "aria-label": true, title: true }}
    >
      <button
        type="button"
        className="st-manager__icon-button"
        onClick={() => onMove(place === "column" ? "above" : "column")}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M4 4h16v2.172a2 2 0 0 1 -.586 1.414l-4.414 4.414v7l-6 2v-8.5l-4.48 -4.928a2 2 0 0 1 -.52 -1.345v-2.227z" />
        </svg>
      </button>
    </Localized>
  );
}

function Hierarchies({
  storedFacetsPlace,
}: {
  // Where the filters were last moved to, if anywhere (facetsPlaceOf): above the resources, they
  // are rendered here rather than in their own column (FacetsColumn).
  storedFacetsPlace: FacetsPlace | undefined;
}) {
  const found = useHierarchy();
  const { shapesGraph: store, hierarchy } = found;
  const { store: data } = useDataModel();
  // What the facets make: the tree shows only what it lets through.
  const { filterShape } = useUrlFilter(found.hierarchy && found.facetShape);
  const { isVisualisations } = useGraphTypes();
  if (!hierarchy) {
    return (
      <p className="st-manager__lens-empty">
        <Localized id={store ? "data-sidebar-no-hierarchy" : "data-sidebar-no-shapes"} />
      </p>
    );
  }
  const filter = filterPattern(filterShape, store!, data);
  return (
    <>
      {found.hierarchy && facetsPlaceOf(found, storedFacetsPlace) === "above" && (
        <HierarchyFacets facetShape={found.facetShape} />
      )}
      {/* Apart from the button here: a folder's page has one too. */}
      {isVisualisations && <NewItemDialogs shapesGraph={store!} />}
      <div className="st-hierarchy-panel">
        <div className="st-manager__section-header st-hierarchy__header">
          <h3>
            <Localized id={isVisualisations ? "sidebar-queries" : "sidebar-resources"} />
          </h3>
          <div className="st-manager__section-actions">
            {isVisualisations ? (
              <NewItemButton shapesGraph={store!} />
            ) : (
              <NewResourceButton hierarchy={hierarchy} shapesGraph={store!} />
            )}
          </div>
        </div>
        <HierarchyTree hierarchy={hierarchy} filter={filter} />
      </div>
    </>
  );
}

// None without anything to draw, whatever the filters leave.
function HierarchyGraphButton() {
  const { hierarchy } = useHierarchy();
  const { store } = useDataModel();
  const { isVisualisations } = useGraphTypes();
  const count = useCached(
    hierarchy && hasGraph(hierarchy, isVisualisations) ? countOf(store, hierarchy, "") : nothing,
  );
  return count > 0 ? <GraphButton /> : null;
}

// One promise, so a render never suspends anew.
const nothing = Promise.resolve(0);

// Without a parent or child role there is no graph to draw. Nor is there one of folders: it would only
// say what their tree does.
const hasGraph = (hierarchy: Hierarchy | undefined, isVisualisations: boolean) =>
  hierarchy?.up !== undefined && !isVisualisations;

// The hierarchy as a graph, on its own page (GraphPage): what the filters let through of it.
export function FilteredHierarchyGraph() {
  const found = useHierarchy();
  const { shapesGraph, hierarchy } = found;
  const { store } = useDataModel();
  const { filterShape } = useUrlFilter(found.hierarchy && found.facetShape);
  const { isVisualisations } = useGraphTypes();
  if (!hierarchy || !hasGraph(hierarchy, isVisualisations)) {
    return (
      <p className="st-manager__lens-empty">
        <Localized id={shapesGraph ? "data-sidebar-no-hierarchy" : "data-sidebar-no-shapes"} />
      </p>
    );
  }
  return (
    <HierarchyGraph
      hierarchy={hierarchy}
      filter={filterPattern(filterShape, shapesGraph!, store)}
    />
  );
}

// A new resource of the data graph, like the data model's own New class and New shape: minted in
// the data graph's namespace, typed as one of the hierarchy's classes (a concept, say), edited through
// the data graph's shapes graphs, and opened once the form is submitted.
function NewResourceButton({
  hierarchy: { classes },
  shapesGraph,
}: {
  hierarchy: Hierarchy;
  shapesGraph: RdfStore;
}) {
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const several = classes.length > 1;
  return (
    <CreateButton
      types={classes.map((cls) => {
        const name = termLabel(cls);
        return {
          shapesGraph,
          label: "new-of-class",
          vars: { name: inSentence(name) },
          name: { text: name },
          kind: (localName(cls) ?? "resource").replace(/[^\w-]/g, "").toLowerCase() || "resource",
          type: cls,
          path: several
            ? `${NEW_RESOURCE_PATH}/${termToSegment(cls, dataModel)}`
            : NEW_RESOURCE_PATH,
          back: "/",
          to: resourcePath,
        };
      })}
    />
  );
}

// A class's name in the middle of a sentence, "New recipe"; an abbreviation stays as it is.
const inSentence = (name: string) =>
  name.replace(/^\p{Lu}(?=\p{Ll})/u, (letter) => letter.toLocaleLowerCase());
