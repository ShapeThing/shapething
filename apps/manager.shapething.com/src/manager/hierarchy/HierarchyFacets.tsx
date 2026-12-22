import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useMemo, useState } from "react";
import { useRendererSettings } from "../app/rendererProps.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { filterRoot, inDefaultGraph, type FacetShape } from "./facetShape.ts";
import { parseFilterShape, serializeFilterShape } from "./filterStorage.ts";

// The filters of a hierarchy's tree, in their own column or above it: the renderer in facet mode, on the data graph, through the
// shape of the hierarchy's st:FacetRole property shapes. Each change hands back the filter shape
// the facets make.
export function HierarchyFacets({
  facetShape: { shapesGraph, nodeShape },
  // The filter so far, from a previous visit (DataSidebar, storage.ts) or from the facets before
  // they moved between their column and the sidebar: they open on it, so the tree and the facets
  // agree from the first paint.
  restoredFilter: currentFilter,
  onChange,
}: {
  facetShape: FacetShape;
  restoredFilter?: RdfStore;
  onChange: (filterShape: RdfStore) => void;
}) {
  const { store } = useDataModel();
  const nodeShapes = useMemo(() => [nodeShape], [nodeShape]);
  // Read once, on mount: later changes flow back through onChange. A copy, so the renderer seeds
  // its own shape from it without touching the one an earlier renderer handed back.
  const [restoredFilter] = useState(() =>
    currentFilter ? parseFilterShape(serializeFilterShape(currentFilter)) : undefined,
  );
  // The renderer seeds its own generated shape from these, once, on mount. Without a root to name
  // there is nothing to restore, the facets then start empty.
  const restoredRoot = restoredFilter && filterRoot(restoredFilter);
  return (
    <div className="st-hierarchy__facets">
      <ShaclRenderer
        {...useRendererSettings()}
        // Only the facets the shapes graph asks for.
        enableMissingShapesGeneration={false}
        mode="facet"
        shapesGraph={shapesGraph}
        nodeShapes={nodeShapes}
        dataGraph={inDefaultGraph(store)}
        filterGraph={restoredRoot ? restoredFilter : undefined}
        filterShape={restoredRoot}
        enableFacetOptionCounts
        enableFacetSingleOptionHiding
        onSubmit={(result: SubmitResult) => onChange(result.dataGraph)}
      />
    </div>
  );
}
