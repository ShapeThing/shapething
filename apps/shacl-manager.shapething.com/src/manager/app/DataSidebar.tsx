import { Localized } from "@fluent/react";
import type { RdfStore } from "rdf-stores";
import { Suspense, use, useState } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { facetShapeOf, filterPattern } from "../hierarchy/facetShape.ts";
import { HierarchyFacets } from "../hierarchy/HierarchyFacets.tsx";
import { HierarchyTree } from "../hierarchy/HierarchyTree.tsx";
import { hierarchiesOfShapes, ShapesGraphsContext } from "../hierarchy/shapesGraphs.ts";
import { SidebarHeader } from "./NamedGraphPage.tsx";
import { SidebarIcon } from "./Sidebar.tsx";
import { SidebarResizer } from "./SidebarResizer.tsx";

// The sidebar of a data graph: its data in the hierarchy its shapes graphs describe with property
// roles (st:ParentRole, st:ChildRole, st:RootRole), such as SKOS concepts by skos:broader, below
// the filters its st:FacetRole property shapes make.
export function DataSidebar({ onCollapse }: { onCollapse: () => void }) {
  return (
    <aside className="st-manager__sidebar">
      <div className="st-manager__sidebar-top">
        <SidebarHeader />
        <div className="st-manager__filter">
          <div className="st-manager__filter-search">
            <span className="st-manager__lens-title">
              <Localized id="data-sidebar-title" />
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
        <Hierarchies />
      </Suspense>
      <SidebarResizer />
    </aside>
  );
}

function Hierarchies() {
  const shapes = use(ShapesGraphsContext);
  const store = shapes && use(shapes);
  const [hierarchy] = store ? hierarchiesOfShapes(store) : [];
  const { store: data } = useDataModel();
  // What the facets make: the tree shows only what it lets through.
  const [filterShape, setFilterShape] = useState<RdfStore>();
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
      <HierarchyFacets facetShape={facetShape} onChange={setFilterShape} />
      <HierarchyTree hierarchy={hierarchy} filter={filter} />
    </>
  );
}
