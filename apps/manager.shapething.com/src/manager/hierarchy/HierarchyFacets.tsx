import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useMemo, useState } from "react";
import { useRendererSettings } from "../app/rendererProps.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { filterRoot, inDefaultGraph, type FacetShape } from "./facetShape.ts";
import { useUrlFilter } from "./urlFilter.ts";

// The filters of a hierarchy's tree, in their own column or above it: the renderer in facet mode, on
// the data graph, through the shape of the hierarchy's st:FacetRole property shapes. What is chosen
// goes to the URL, which the tree filters by (urlFilter.ts).
export function HierarchyFacets({ facetShape }: { facetShape: FacetShape }) {
  const { filterShape, revision, setFilter } = useUrlFilter(facetShape);
  return (
    <Facets
      // Edited data gives another facet shape, which the renderer starts again for: from the filter
      // as it is now.
      key={`${revision} ${facetShape.nodeShape.value}`}
      facetShape={facetShape}
      filterShape={filterShape}
      onChange={setFilter}
    />
  );
}

function Facets({
  facetShape: { shapesGraph, nodeShape },
  filterShape,
  onChange,
}: {
  facetShape: FacetShape;
  filterShape: RdfStore | undefined;
  onChange: (filterShape: RdfStore) => void;
}) {
  const { store } = useDataModel();
  const nodeShapes = useMemo(() => [nodeShape], [nodeShape]);
  // Read once, on mount: from then on the renderer has its own.
  const [restoredFilter] = useState(filterShape);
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
        filterGraph={restoredFilter}
        filterShape={restoredRoot}
        enableFacetOptionCounts
        enableFacetSingleOptionHiding
        onSubmit={(result: SubmitResult) => onChange(result.dataGraph)}
      />
    </div>
  );
}
