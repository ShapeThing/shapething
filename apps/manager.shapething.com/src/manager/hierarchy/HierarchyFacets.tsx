import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useMemo, useState } from "react";
import { useRendererSettings } from "../app/rendererProps.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { filterRoot, inDefaultGraph, type FacetShape } from "./facetShape.ts";
import { shownData } from "../visualisations/shownData.ts";
import { useUrlFilter } from "./urlFilter.ts";

// The filters of a hierarchy's tree, in their own column or above it: the renderer in facet mode, on
// the data graph, through the shape of the hierarchy's st:FacetRole property shapes. What is chosen
// goes to the URL, which the tree filters by (urlFilter.ts).
export function HierarchyFacets({ facetShape }: { facetShape: FacetShape }) {
  const { filterShape, revision, setFilter } = useUrlFilter(facetShape);
  const data = shownData(useDataModel());
  // The renderer starts again for edited data and for another facet shape: from the filter as it is now.
  const [shown, setShown] = useState({ data, version: 0 });
  if (shown.data !== data) setShown({ data, version: shown.version + 1 });
  return (
    <Facets
      key={`${revision} ${shown.version} ${facetShape.nodeShape.value}`}
      data={data}
      facetShape={facetShape}
      filterShape={filterShape}
      onChange={setFilter}
    />
  );
}

function Facets({
  data,
  facetShape: { shapesGraph, nodeShape },
  filterShape,
  onChange,
}: {
  data: RdfStore;
  facetShape: FacetShape;
  filterShape: RdfStore | undefined;
  onChange: (filterShape: RdfStore) => void;
}) {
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
        dataGraph={inDefaultGraph(data)}
        filterGraph={restoredFilter}
        filterShape={restoredRoot}
        enableFacetOptionCounts
        enableFacetSingleOptionHiding
        onSubmit={(result: SubmitResult) => onChange(result.dataGraph)}
      />
    </div>
  );
}
