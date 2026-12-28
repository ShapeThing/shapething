import { useEffect } from "react";
import type { RdfStore } from "rdf-stores";
import { getReactivity } from "@/helpers/reactiveRdfStore.ts";
import { isDirtyComparedTo } from "@/validation/dirtyConstraint.ts";

/** Calls `onDirtyChange` when `dataGraph` starts or stops to differ from `openedStore`. */
export function useDirtyChange(
  dataGraph: RdfStore,
  openedStore: RdfStore,
  onDirtyChange: ((dirty: boolean) => void) | undefined,
): void {
  // Checked once per task's worth of writes (a transaction writes many quads), not on each write -
  // still before the next event, so a value written on blur counts by the click that caused it.
  // Subscribed to directly rather than read with useReactiveRead: re-rendering from up here would
  // remount widgets mid-edit (see submitAttempt below).
  useEffect(() => {
    const reactivity = getReactivity(dataGraph);
    if (!reactivity || !onDirtyChange) return;
    const differs = isDirtyComparedTo(openedStore);
    let dirty = false;
    let pending = false;
    let active = true;
    const unsubscribe = reactivity.subscribe(
      [{ subject: null, predicate: null, object: null, graph: null }],
      () => {
        if (pending) return;
        pending = true;
        queueMicrotask(() => {
          pending = false;
          if (!active) return;
          const next = differs(dataGraph.asDataset());
          if (next === dirty) return;
          dirty = next;
          onDirtyChange(dirty);
        });
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [dataGraph, openedStore, onDirtyChange]);
}
