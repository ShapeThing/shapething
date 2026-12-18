import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { NamedNode } from "@rdfjs/types";
import { localName } from "@/helpers/localName.ts";
import { noRefetch } from "@/helpers/noRefetch.ts";
import { prefixedIri } from "@/helpers/prefixedIri.ts";
import {
  isLovSearchable,
  labelMatches,
  type LovTerm,
  type LovTermType,
  searchLovTerms,
} from "@/helpers/lovTermSearch.ts";
import type { SearchGroup, SuggestedBundle } from "@/helpers/suggestedValues.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";

const LOV_SEARCH_DEBOUNCE_MS = 200;
// lovTermSearch.ts's own 10-result cap already bounds that half of the list - this caps the local
// half the same way, so a large candidate list can't make the dropdown unbounded.
const MAX_LOCAL_SUGGESTIONS = 20;

export type Suggestion =
  | { kind: "bundle"; bundle: SuggestedBundle }
  | { kind: "suggested" | "local"; iri: NamedNode }
  // st:searchValues: a value a caller handed in to be searched, with the label of its group when it
  // has one (see suggestedValues.ts's SearchGroup).
  | { kind: "search"; iri: NamedNode; group?: string }
  | {
      kind: "lov";
      term: LovTerm;
    };

// Two suggestion sources for an IRI-typed autocomplete field: IRIs the caller already knows are
// relevant (instant, zero-latency, and the only source that can ever know about a project-
// specific/custom term LOV has never heard of - see knownPredicates.ts/knownIris.ts for the two
// current callers), and a live lookup against a static mirror of LOV (Linked Open Vocabularies)
// for published-vocabulary terms, once a vocabulary prefix has been typed ("skos:bro") -
// debounced, async, and only ever for a prefixed query, since the mirror has nothing to answer an
// unprefixed one with (see lovTermSearch.ts, also for why this is a network call rather than a
// bundled term list). `suggestions` puts local matches first since they're already visible by
// the time the mirror's request round-trips, so results only ever append, never reshuffle, once
// it responds. `lovTypes` scopes the LOV half to just classes, just properties, or (when
// omitted) both - see PathItemModal's usePredicateSuggestions (properties only) and IRIEditor's
// use (shape-configurable via st:iriType) for the two current callers.
//
// `enabled` gates the LOV half only (the local half stays free/instant either way): both callers
// pass their own combobox's `suggestionsOpen` state, since `query` is seeded from the field's
// already-committed value on mount (IRIEditor's `localValue`/PathItemModal's `predicateInput`
// both start from the current term, not empty) - without this gate, every rendered field with an
// existing value would fire a LOV search nobody asked for, not just ones the user is editing.
//
// `suggested` (IRIEditor's st:suggestedValues) comes before both: the shape author's own picks,
// all of them offered on a bare focus (like AutoCompleteEditor's st:suggestedValues list), then
// narrowed by the same prefix match as the local half once something is typed. `bundles` (the
// st:suggestedValues items that add several values at once, see helpers/suggestedValues.ts) come
// first of all, narrowed by a match on their label.
export function useLovSuggestions(
  candidates: NamedNode[],
  query: string,
  options?: {
    lovTypes?: LovTermType[];
    enabled?: boolean;
    suggested?: NamedNode[];
    bundles?: SuggestedBundle[];
    // st:searchValues: IRIs searched alongside the candidates, each offered under its group's label
    // (a generic heading when it has none) - only once a query is typed, unlike `suggested`.
    searchGroups?: SearchGroup[];
    // Each candidate's label by IRI, for matching a typed word against it too (labelMatches):
    // "expr" finds RDA's C10006 "expression", whose IRI says nothing.
    labels?: ReadonlyMap<string, string>;
  },
): {
  suggestions: Suggestion[];
  isSearchingLov: boolean;
} {
  const {
    lovTypes,
    enabled = true,
    suggested = [],
    bundles = [],
    searchGroups = [],
    labels,
  } = options ?? {};
  const { sourcePrefixes } = useEnvironment();
  const [debounced, setDebounced] = useState<string>();

  // Cleared during render (not in the effect) the moment the search goes inactive.
  const active = enabled && !!query;
  if (!active && debounced !== undefined) setDebounced(undefined);

  useEffect(() => {
    if (!active) return;
    const timeout = setTimeout(() => setDebounced(query), LOV_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [query, active]);

  // Only a query naming a vocabulary prefix can be answered at all (see lovTermSearch.ts) - an
  // unprefixed one is left disabled here rather than fired and answered empty, so the dropdown
  // never flashes the LOV half's loading row for it.
  const lovQuery = debounced !== undefined && isLovSearchable(debounced) ? debounced : undefined;

  // A LOV network failure degrades to "no LOV results" rather than being surfaced anywhere, so
  // React Query's own error state is deliberately left unread - `retry: false` avoids silently
  // triple-retrying (React Query's default) before giving up on something nobody sees anyway.
  const { data: lovResults, isLoading: isSearchingLov } = useQuery({
    queryKey: ["lov-term-search", lovQuery, lovTypes?.join(",")],
    queryFn: () => searchLovTerms(lovQuery ?? "", lovTypes),
    enabled: lovQuery !== undefined,
    ...noRefetch,
  });

  // Empty query -> no local matches, not "every candidate": an empty-string prefix technically
  // starts every candidate, but a bare focus (before any typing) opening onto the full candidate
  // list is exactly the "shows suggestions immediately" behavior callers don't want.
  //
  // Prefix (startsWith), not substring - checked against the candidate's local name (what a user
  // normally types, e.g. "alpha" for .../project-alpha), its full IRI (typing/pasting from the
  // very start of the URL), and its prefixed CURIE (typing e.g. "ex:proj") - never a mid-string
  // match against any of the three. With `labels`, also a word of its label (labelMatches).
  const matchesQuery = (candidate: NamedNode) => {
    const lowerQuery = query.toLowerCase();
    if ((localName(candidate) ?? "").toLowerCase().startsWith(lowerQuery)) return true;
    if (candidate.value.toLowerCase().startsWith(lowerQuery)) return true;
    const prefixed = prefixedIri(candidate, sourcePrefixes);
    if (prefixed !== undefined && prefixed.toLowerCase().startsWith(lowerQuery)) return true;
    const label = labels?.get(candidate.value);
    return label !== undefined && labelMatches(label, query);
  };

  const bundleMatches = query
    ? bundles.filter((bundle) => bundle.label?.toLowerCase().includes(query.toLowerCase()))
    : bundles;
  const suggestedMatches = query ? suggested.filter(matchesQuery) : suggested;
  const suggestedUris = new Set(suggestedMatches.map((iri) => iri.value));

  // st:searchValues: searched like the candidates, but never on a bare focus (a search source, not
  // a suggestion), and each offered under its own group (its bundle's label, or a generic heading).
  const searchMatches: Suggestion[] = query
    ? searchGroups.flatMap((group) =>
        group.values
          .filter((value) => !suggestedUris.has(value.value) && matchesQuery(value))
          .map((iri): Suggestion => ({ kind: "search", iri, group: group.label })),
      )
    : [];
  const searchUris = new Set(
    searchMatches.flatMap((suggestion) =>
      suggestion.kind === "search" ? [suggestion.iri.value] : [],
    ),
  );

  const localMatches = query
    ? candidates
        .filter(
          (candidate) =>
            !suggestedUris.has(candidate.value) &&
            !searchUris.has(candidate.value) &&
            matchesQuery(candidate),
        )
        .slice(0, MAX_LOCAL_SUGGESTIONS)
    : [];

  // A candidate already offered as a "suggested", "search" or "local" match can also come back from
  // the LOV mirror - its prefix search finds an already-in-use skos:broader just as reliably as a
  // brand-new one. Drop it from the "lov" half so it doesn't render twice.
  const shownUris = new Set([
    ...suggestedUris,
    ...searchUris,
    ...localMatches.map((candidate) => candidate.value),
  ]);
  const lovMatches = (lovResults ?? []).filter((term) => !shownUris.has(term.uri.value));

  const suggestions: Suggestion[] = [
    ...bundleMatches.map((bundle): Suggestion => ({ kind: "bundle", bundle })),
    ...suggestedMatches.map((iri): Suggestion => ({ kind: "suggested", iri })),
    ...searchMatches,
    ...localMatches.map((iri): Suggestion => ({ kind: "local", iri })),
    ...lovMatches.map((term): Suggestion => ({ kind: "lov", term })),
  ];

  return {
    suggestions,
    isSearchingLov: lovQuery !== undefined && isSearchingLov,
  };
}
