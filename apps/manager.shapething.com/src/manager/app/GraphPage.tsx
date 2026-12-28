import { Localized } from "@fluent/react";
import { Suspense } from "react";
import type { RouteObject } from "react-router";
import { FilteredHierarchyGraph } from "./DataSidebar.tsx";
import { useGraphLens } from "./graphLens.tsx";
import { GRAPH_PATH } from "./paths.ts";
import { FilteredDataModelGraph } from "./Sidebar.tsx";

// What the sidebar's filters leave of its tree, drawn as a graph: the classes and shapes of a data
// model, or the resources of a data graph.
function GraphPage() {
  const { lens } = useGraphLens();
  return (
    <div className="st-manager__graph-page">
      <Suspense
        fallback={
          <p className="st-manager__lens-empty">
            <Localized id="loading" />
          </p>
        }
      >
        {lens === "data" ? <FilteredHierarchyGraph /> : <FilteredDataModelGraph />}
      </Suspense>
    </div>
  );
}

export const graphRoute: RouteObject = { path: GRAPH_PATH.slice(1), element: <GraphPage /> };
