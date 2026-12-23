import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { noRefetch } from "@/helpers/noRefetch.ts";
import { searchQueryFor } from "@/widgets/implementations/shui/editors/AutoCompleteEditor/searchQuery.ts";
import { filterConformingResults } from "@/widgets/implementations/shui/editors/AutoCompleteEditor/validateSearchResults.ts";
import { useEnvironment } from "./useEnvironment.tsx";
import { useInterfaceLanguage } from "./useInterfaceLanguage.tsx";
import {
  runFederatedQuery,
  searchInstances,
  substituteSearchParameters,
  type SearchResult,
} from "./query.ts";

const SEARCH_DEBOUNCE_MS = 200;

// Whether `result`'s label or IRI is a whole-string ("full text") match for `search`, rather than
// just containing it somewhere - used to boost such results to the top, the same way
// buildSearchQuery's SPARQL scoring (query.ts) does for the local sh:class search.
function isExactMatch(result: SearchResult, search: string): boolean {
  if (!search) return false;
  const needle = search.trim().toLowerCase();
  return result.label?.toLowerCase() === needle || result.iri.value.toLowerCase() === needle;
}

/**
 * Runs `shape`'s `shui:searchQuery` (asserted directly on the property shape, independent of
 * sh:in - see searchQuery.ts) for `search`, substituting the spec's reserved $searchTerm/
 * $uiLanguage parameters and resolving LabelRole/ClassificationRole/DepictionRole via sh:node the same
 * way a federated sh:select does (see useSelectOptions.tsx) - the fulltext-search counterpart to
 * searchInstances, for backends with their own text index. Results are then filtered down to only
 * the values that still conform to `shape`'s other constraints (see validateSearchResults.ts, spec
 * §10.2), the same as searchConformingInstances does for the local sh:class search. Non-NamedNode
 * results are dropped since AutoCompleteEditor
 * only ever applies IRI values.
 */
async function runSearchQuery(
  shape: PropertyUIElement,
  query: string,
  search: string,
  uiLanguage: string,
  corsProxyUrl: string | undefined,
  signal: AbortSignal,
): Promise<SearchResult[]> {
  const substituted = substituteSearchParameters(query, search, uiLanguage);
  const results = await filterConformingResults(
    shape,
    await runFederatedQuery(substituted, shape, uiLanguage, corsProxyUrl, signal),
  );

  return results
    .flatMap((result): SearchResult[] =>
      result.term.termType === "NamedNode"
        ? [
            {
              iri: result.term,
              label: result.label,
              classifications: result.classifications,
              depiction: result.depiction,
              icon: result.icon,
            },
          ]
        : [],
    )
    .toSorted((a, b) => {
      const aExact = isExactMatch(a, search);
      const bExact = isExactMatch(b, search);
      if (aExact !== bExact) return aExact ? -1 : 1;

      if (a.label && b.label) {
        return a.label.localeCompare(b.label);
      }

      return a.iri.value.localeCompare(b.iri.value);
    });
}

/**
 * searchInstances' local sh:class search, filtered down to only the instances that also conform to
 * `shape`'s other constraints - its sh:node in particular, which the sh:class query itself knows
 * nothing about. Same check as runSearchQuery's results get (see validateSearchResults.ts).
 */
async function searchConformingInstances(
  shape: PropertyUIElement,
  search: string,
  uiLanguage: string,
  corsProxyUrl: string | undefined,
  signal: AbortSignal,
): Promise<SearchResult[]> {
  const results = await searchInstances(shape, search, corsProxyUrl, signal, uiLanguage);
  const conforming = await filterConformingResults(
    shape,
    results.map((result) => ({ ...result, term: result.iri })),
  );
  const conformingValues = new Set(conforming.map((result) => result.term.value));
  return results.filter((result) => conformingValues.has(result.iri.value));
}

/**
 * Search-as-you-type against `shape`'s sh:class instances (see searchInstances) - or, when `shape`
 * declares a `shui:searchQuery`, against that query instead (see runSearchQuery), then filtered to
 * only the results that still conform to `shape`'s other constraints (see validateSearchResults.ts,
 * spec §10.2).
 * `search` starts undefined - not yet debounced/queried at all - so opening an editor doesn't fire
 * a query until setSearch is actually called; `results` mirrors that by staying undefined until
 * then too, the same distinction AutoCompleteEditor's own state used to track by hand.
 */
export function useInstanceSearch(shape: PropertyUIElement): {
  search: string;
  setSearch: (value: string) => void;
  results: SearchResult[] | undefined;
  isLoading: boolean;
  error: unknown;
  reset: () => void;
} {
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const { corsProxyUrl } = useEnvironment();
  const searchQuery = useMemo(() => searchQueryFor(shape), [shape]);
  const [search, setSearch] = useState<string>();
  const [debounced, setDebounced] = useState<string>();

  useEffect(() => {
    if (search === undefined) return;
    const timeout = setTimeout(() => setDebounced(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [search]);

  const { data, isLoading, error } = useQuery({
    queryKey: [
      "instance-search",
      shape.propertyShapes.map((s) => s.value),
      searchQuery,
      debounced,
      activeInterfaceLanguage,
    ],
    // `signal` aborts a search the next keystroke has superseded - see runQuery.
    queryFn: ({ signal }) =>
      (searchQuery
        ? runSearchQuery(
            shape,
            searchQuery,
            debounced ?? "",
            activeInterfaceLanguage,
            corsProxyUrl,
            signal,
          )
        : searchConformingInstances(
            shape,
            debounced ?? "",
            activeInterfaceLanguage,
            corsProxyUrl,
            signal,
          )
      ).catch((cause) => {
        if (signal.aborted) throw cause;
        console.error("[shacl-renderer] instance search failed", cause);
        throw cause;
      }),
    enabled: debounced !== undefined,
    ...noRefetch,
  });

  return {
    search: search ?? "",
    setSearch,
    results: debounced === undefined ? undefined : (data ?? []),
    isLoading: debounced !== undefined && isLoading,
    error: debounced === undefined ? undefined : error,
    reset: () => {
      setSearch(undefined);
      setDebounced(undefined);
    },
  };
}
