import { useEffect, useLayoutEffect, useRef } from "react";
import type { RdfStore } from "rdf-stores";
import type { Environment } from "@/environment.ts";
import { diffQuads } from "@/helpers/diffQuads.ts";
import { getReactivity } from "@/helpers/reactiveRdfStore.ts";
import { snapshotStore } from "@/helpers/snapshotStore.ts";
import { withoutImported } from "@/helpers/withoutImported.ts";

/**
 * Calls `onSubmit` after every edit of `dataGraph`, with what changed since the last call - not since
 * the start, as a submit button's does: an undo of an edit that was submitted is a change too.
 */
export function useAutoSubmit(
  dataGraph: RdfStore,
  importedDataGraph: RdfStore | undefined,
  onSubmit: Environment["onSubmit"],
): void {
  // The latest one, without starting over - see facet mode's fireRef.
  const onSubmitRef = useRef(onSubmit);
  useLayoutEffect(() => {
    onSubmitRef.current = onSubmit;
  });

  useEffect(() => {
    let submitted = snapshotStore(dataGraph);
    let pending = false;
    // Once per task's worth of writes, before the next event, as useDirtyChange. Also when the form
    // is gone by then: the edit was made.
    return getReactivity(dataGraph)?.subscribe(
      [{ subject: null, predicate: null, object: null, graph: null }],
      () => {
        if (pending) return;
        pending = true;
        queueMicrotask(() => {
          pending = false;
          const quads = dataGraph.getQuads();
          const { additions, deletions } = diffQuads(submitted.getQuads(), quads);
          if (additions.length + deletions.length === 0) return;
          submitted = snapshotStore(dataGraph);
          onSubmitRef.current?.({
            dataGraph: withoutImported(quads, importedDataGraph),
            additions,
            deletions,
          });
        });
      },
    );
  }, [dataGraph, importedDataGraph]);
}
