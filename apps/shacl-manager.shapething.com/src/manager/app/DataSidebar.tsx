import { Localized, useLocalization } from "@fluent/react";
import { localName } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { Suspense, use, useState } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { facetShapeOf, filterPattern } from "../hierarchy/facetShape.ts";
import { HierarchyFacets } from "../hierarchy/HierarchyFacets.tsx";
import { HierarchyTree } from "../hierarchy/HierarchyTree.tsx";
import { NEW_RESOURCE_PATH, resourcePath } from "../hierarchy/ResourcePage.tsx";
import type { Hierarchy } from "../hierarchy/roles.ts";
import { hierarchiesOfShapes, ShapesGraphsContext } from "../hierarchy/shapesGraphs.ts";
import { CreateButton } from "./edit/CreateButton.tsx";
import { SidebarHeader } from "./NamedGraphPage.tsx";
import { useTermLabel } from "./termLabel.ts";
import { SidebarIcon } from "./Sidebar.tsx";
import { SidebarResizer } from "./SidebarResizer.tsx";

// The sidebar of a data graph: its data in the hierarchy its shapes graphs describe with property
// roles (st:ParentRole, st:ChildRole, st:RootRole), such as SKOS concepts by skos:broader, below
// the filters its st:FacetRole property shapes make.
export function DataSidebar({ onCollapse }: { onCollapse: () => void }) {
  // The lens is named after the data graph itself: its label, or plain Data when it declares none.
  const { dataModelIRI } = useDataModel();
  const termLabel = useTermLabel();
  const { l10n } = useLocalization();
  return (
    <aside className="st-manager__sidebar">
      <div className="st-manager__sidebar-top">
        <SidebarHeader />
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
      <div className="st-manager__section-header st-hierarchy__header">
        <h3>
          <Localized id="sidebar-resources" />
        </h3>
        <div className="st-manager__section-actions">
          <NewResourceButton hierarchy={hierarchy} shapesGraph={store!} />
        </div>
      </div>
      <HierarchyTree hierarchy={hierarchy} filter={filter} />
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
