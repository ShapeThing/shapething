import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useMemo } from "react";
import { useRendererSettings } from "../app/rendererProps.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { filterRoot, inDefaultGraph, type FacetShape } from "./facetShape.ts";

// The filters above a hierarchy's tree: the renderer in facet mode, on the data graph, through the
// shape of the hierarchy's st:FacetRole property shapes. Each change hands back the filter shape
// the facets make.
export function HierarchyFacets({
  facetShape: { shapesGraph, nodeShape },
  // A filter from a previous visit (DataSidebar, storage.ts): the facets open on it, so the tree and
  // the facets agree from the first paint.
  restoredFilter,
  onChange,
}: {
  facetShape: FacetShape;
  restoredFilter?: RdfStore;
  onChange: (filterShape: RdfStore) => void;
}) {
  const { store } = useDataModel();
  const nodeShapes = useMemo(() => [nodeShape], [nodeShape]);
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
