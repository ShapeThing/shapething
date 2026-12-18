import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useMemo } from "react";
import { useRendererSettings } from "../app/rendererProps.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { inDefaultGraph, type FacetShape } from "./facetShape.ts";

// The filters above a hierarchy's tree: the renderer in facet mode, on the data graph, through the
// shape of the hierarchy's st:FacetRole property shapes. Each change hands back the filter shape
// the facets make.
export function HierarchyFacets({
  facetShape: { shapesGraph, nodeShape },
  onChange,
}: {
  facetShape: FacetShape;
  onChange: (filterShape: RdfStore) => void;
}) {
  const { store } = useDataModel();
  const nodeShapes = useMemo(() => [nodeShape], [nodeShape]);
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
        enableFacetOptionCounts
        enableFacetSingleOptionHiding
        onSubmit={(result: SubmitResult) => onChange(result.dataGraph)}
      />
    </div>
  );
}
