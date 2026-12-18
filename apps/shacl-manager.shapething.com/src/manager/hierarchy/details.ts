import type { RdfStore } from "rdf-stores";
import { useEffect, useSyncExternalStore } from "react";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { detailsOf, type RowDetails } from "./queries.ts";
import type { Hierarchy } from "./roles.ts";

// The rows on screen ask for their details; those asked for in the same frame load together, so a
// scroll through a long level costs a query per frame rather than one per row. Per store and
// hierarchy, as an edit makes a new store.
type Batches = {
  details: Map<string, RowDetails>;
  pending: Map<string, Resource>;
  scheduled: boolean;
  version: number;
  listeners: Set<() => void>;
};

// Per filter too: the counts are of the rows it lets through.
const batchesByStore = new WeakMap<RdfStore, WeakMap<Hierarchy, Map<string, Batches>>>();

function batchesOf(store: RdfStore, hierarchy: Hierarchy, filter: string): Batches {
  let byHierarchy = batchesByStore.get(store);
  if (!byHierarchy) batchesByStore.set(store, (byHierarchy = new WeakMap()));
  let byFilter = byHierarchy.get(hierarchy);
  if (!byFilter) byHierarchy.set(hierarchy, (byFilter = new Map()));
  let batches = byFilter.get(filter);
  if (!batches) {
    batches = {
      details: new Map(),
      pending: new Map(),
      scheduled: false,
      version: 0,
      listeners: new Set(),
    };
    byFilter.set(filter, batches);
  }
  return batches;
}

async function load(store: RdfStore, hierarchy: Hierarchy, filter: string, batches: Batches) {
  batches.scheduled = false;
  const terms = [...batches.pending.values()];
  batches.pending.clear();
  try {
    for (const [key, details] of await detailsOf(store, hierarchy, filter, terms)) {
      batches.details.set(key, details);
    }
  } catch (error) {
    console.warn("[shacl-manager] Could not load the details of a hierarchy's rows:", error);
  }
  batches.version++;
  for (const listener of batches.listeners) listener();
}

// The details of the terms, undefined for those whose batch hasn't loaded yet.
export function useRowDetails(
  store: RdfStore,
  hierarchy: Hierarchy,
  filter: string,
  terms: Resource[],
): (RowDetails | undefined)[] {
  const batches = batchesOf(store, hierarchy, filter);
  useSyncExternalStore(
    (listener) => {
      batches.listeners.add(listener);
      return () => batches.listeners.delete(listener);
    },
    () => batches.version,
  );
  const keys = terms.map(termKey);
  useEffect(() => {
    terms.forEach((term, index) => {
      if (!batches.details.has(keys[index]!)) batches.pending.set(keys[index]!, term);
    });
    if (batches.pending.size === 0 || batches.scheduled) return;
    batches.scheduled = true;
    requestAnimationFrame(() => void load(store, hierarchy, filter, batches));
    // The keys stand for the terms.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, hierarchy, filter, batches, keys.join(" ")]);
  return keys.map((key) => batches.details.get(key));
}
