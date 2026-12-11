import type { Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { noRefetch } from "@/helpers/noRefetch.ts";
import {
  constructStore,
  dataEndpointKey,
  dataEndpointSource,
  selectBindings,
  type QuerySource,
} from "@/helpers/queryEngine.ts";
import {
  collectionPageQuery,
  collectionPatterns,
  filterShapeFromStore,
  pageDescriptionQuery,
  type CollectionPage,
} from "@/collection/collectionQuery.ts";
import {
  matchCountQuery,
  parseInstances,
  parseMatchCount,
  type FacetPatterns,
} from "@/facets/facetQueries.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";

export type Collection = {
  rows: Term[];
  // Every resource in the collection, not just this page - undefined until counted.
  total: number | undefined;
  // Where the rows' own data is: the dataGraph, Environment.dataEndpoint's store, or for a SPARQL
  // endpoint the page's triples fetched from there (see pageDescriptionQuery).
  dataGraph: RdfStore;
  isLoading: boolean;
  error: unknown;
};

export type CollectionSource = {
  source: QuerySource;
  // Identifies `source` in query cache keys.
  sourceKey: string;
  patterns: FacetPatterns;
  corsProxyUrl?: string;
};

/**
 * Where a collection output (table or calendar mode) reads from - the dataGraph, or
 * Environment.dataEndpoint - and the targets of `rootShapes` narrowed by
 * Environment.filterGraph (and filterShape), as patterns for the queries in collection/ and calendar/.
 */
export function useCollectionSource(rootShapes: Quad_Subject[]): CollectionSource {
  const { dataGraph, shapesGraph, dataEndpoint, corsProxyUrl, filterGraph, filterShape } =
    useEnvironment();
  return useMemo(() => {
    const source: QuerySource = dataEndpoint
      ? dataEndpointSource(dataEndpoint)
      : { kind: "local", store: dataGraph };
    return {
      source,
      sourceKey: dataEndpointKey(dataEndpoint),
      patterns: collectionPatterns({
        rootShapes,
        shapesGraph,
        filterShape: filterGraph ? filterShapeFromStore(filterGraph, filterShape) : undefined,
        compileOptions: {
          classGraphs: source.kind === "local" ? [shapesGraph, source.store] : [shapesGraph],
        },
      }),
      corsProxyUrl,
    };
  }, [rootShapes, shapesGraph, filterGraph, filterShape, dataEndpoint, dataGraph, corsProxyUrl]);
}

/**
 * The resources `query` selects (as ?this) and, from an endpoint, their data - in one query, so a
 * new result swaps in whole, never new rows over the previous rows' data. The previous result stays
 * shown while the next one loads. `query` undefined runs nothing.
 */
export function useResourcesWithData(
  { source, sourceKey, corsProxyUrl }: CollectionSource,
  query: string | undefined,
): { rows: Term[]; dataGraph: RdfStore; isLoading: boolean; error: unknown } {
  const { dataGraph } = useEnvironment();
  const result = useQuery({
    queryKey: ["collection-resources", sourceKey, query],
    queryFn: async () => {
      const rows = parseInstances(await selectBindings(query!, source, { corsProxyUrl }));
      const descriptionQuery = source.kind === "endpoint" ? pageDescriptionQuery(rows) : undefined;
      // A local source (the dataGraph, or a dataEndpoint loaded into a store) holds the rows' data.
      const rowsDataGraph = descriptionQuery
        ? await constructStore(descriptionQuery, source, { corsProxyUrl })
        : source.kind === "local"
          ? source.store
          : undefined;
      return { rows, rowsDataGraph };
    },
    enabled: query !== undefined,
    placeholderData: keepPreviousData,
    ...noRefetch,
  });
  return {
    rows: result.data?.rows ?? [],
    dataGraph: result.data?.rowsDataGraph ?? dataGraph,
    isLoading: result.isLoading,
    error: result.error,
  };
}

/**
 * One page of table mode's collection: the targets of `rootShapes`, narrowed by
 * Environment.filterGraph - see collection/collectionQuery.ts - with the total for a pager.
 */
export function useCollection(rootShapes: Quad_Subject[], page: CollectionPage): Collection {
  const collectionSource = useCollectionSource(rootShapes);
  const { source, sourceKey, patterns, corsProxyUrl } = collectionSource;
  const resources = useResourcesWithData(collectionSource, collectionPageQuery(patterns, page));

  const countQuery = matchCountQuery(patterns);
  const totalResult = useQuery({
    queryKey: ["collection-count", sourceKey, countQuery],
    queryFn: async () =>
      parseMatchCount(await selectBindings(countQuery, source, { corsProxyUrl })),
    placeholderData: keepPreviousData,
    ...noRefetch,
  });

  return {
    ...resources,
    total: totalResult.data,
    error: resources.error ?? totalResult.error,
  };
}
