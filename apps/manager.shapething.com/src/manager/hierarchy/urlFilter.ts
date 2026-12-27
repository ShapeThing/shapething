import type { RdfStore } from "rdf-stores";
import { useMemo, useSyncExternalStore } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { FacetShape } from "./facetShape.ts";
import { filterFromParams, filterParams, searchWithFilter } from "./filterParams.ts";

// The filters live in the query of the page's URL (filterParams.ts): a graph opened anew starts
// without any, while a reload, Back and a shared link have them. The manager's pages are in the
// hash, so its links keep the query, and the filters with it.

// The query as last seen here, and how often Back or Forward changed it.
let seen = { search: "", revision: 0 };
const listeners = new Set<() => void>();
const see = (next: typeof seen) => {
  seen = next;
  for (const listener of listeners) listener();
};
const onPopState = () => {
  if (location.search !== seen.search) see(snapshot());
};
function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("popstate", onPopState);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("popstate", onPopState);
  };
}
function snapshot() {
  // Back, Forward or another graph.
  if (location.search !== seen.search) {
    seen = { search: location.search, revision: seen.revision + 1 };
  }
  return seen;
}

// The query of the open graph, also when the browser has gone Back from it already.
export const openGraphSearch = () => seen.search;

export function useUrlFilter(facetShape: FacetShape | undefined): {
  filterShape: RdfStore | undefined;
  // Another number when the filters changed other than through setFilter: facets, which keep their
  // own state, then start again from the URL.
  revision: number;
  setFilter: (filterShape: RdfStore) => void;
  // Without any filters, the facets' own fields too.
  clearFilter: () => void;
} {
  const { search, revision } = useSyncExternalStore(subscribe, snapshot);
  const { prefixes } = useDataModel();
  const filterShape = useMemo(
    () => facetShape && filterFromParams(new URLSearchParams(search), facetShape, prefixes),
    [search, facetShape, prefixes],
  );
  // In place of the entry in the history: Back leaves the page rather than undo a letter typed.
  const setFilter = (next: RdfStore) => {
    if (!facetShape) return;
    const changed = searchWithFilter(
      location.search,
      filterParams(next, facetShape, prefixes),
      facetShape,
    );
    if (changed === seen.search) return;
    history.replaceState(history.state, "", `${location.pathname}${changed}${location.hash}`);
    see({ ...seen, search: location.search });
  };
  const clearFilter = () => {
    if (!facetShape) return;
    const cleared = searchWithFilter(location.search, [], facetShape);
    history.replaceState(history.state, "", `${location.pathname}${cleared}${location.hash}`);
    see({ search: location.search, revision: seen.revision + 1 });
  };
  return { filterShape, revision, setFilter, clearFilter };
}
