import { notifyManager, type QueryClient, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Loading } from "@/helpers/icons.tsx";
import { useRequestGuard } from "@/helpers/requestGuard.ts";
import {
  settleGateContext,
  useRegisterPending,
} from "@/outputs/render/contexts/loadingIndicatorContext.tsx";

/**
 * The indicator of a closed gate. Unlike a LoadingFallback it ignores the `loadingIndicator` prop
 * when that is `null`: the form is invisible, so the indicator is all there is to see. It is outside
 * its own gate's provider, so it registers with an outer gate (a nested renderer) as pending.
 */
function SettleIndicator({ children }: { children: React.ReactNode }) {
  useRegisterPending();
  return <>{children ?? <Loading />}</>;
}

/**
 * Whether any query of the renderer's QueryClient is fetching, while `active`. Not useIsFetching:
 * that counts every query in the cache on every cache event, which with a query per value (a list
 * of hundreds of rows has thousands) costs the square of their number. Here each event only adds
 * or removes its own query, and only "any or none" is state, so a query starting while others run
 * doesn't render the gate again. Unsubscribed once inactive: an open gate no longer listens.
 */
function useAnyFetching(active: boolean): boolean {
  const queryClient = useQueryClient();
  const store = useMemo(() => fetchingStore(queryClient, active), [queryClient, active]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

/** Whether any query of `queryClient` is fetching, as a store for useSyncExternalStore. */
function fetchingStore(queryClient: QueryClient, active: boolean) {
  const cache = queryClient.getQueryCache();
  // The fetching queries, by hash: read from the cache once, then kept up to date by its events.
  let fetching: Set<string> | undefined;
  const current = () =>
    (fetching ??= new Set(
      cache
        .getAll()
        .filter(({ state }) => state.fetchStatus === "fetching")
        .map(({ queryHash }) => queryHash),
    ));
  return {
    subscribe: (onChange: () => void) => {
      if (!active) return () => {};
      // Read again: what happened before subscribing wasn't heard.
      fetching = undefined;
      const unsubscribe = cache.subscribe(({ type, query }) => {
        if (type !== "removed" && query.state.fetchStatus === "fetching") {
          current().add(query.queryHash);
        } else current().delete(query.queryHash);
        // Not at once: a component making its query while it renders is an event too, and React
        // allows no state update of the gate during that render. react-query's own hooks wait the
        // same way.
        notifyManager.schedule(onChange);
      });
      return () => {
        unsubscribe();
        fetching = undefined;
      };
    },
    getSnapshot: () => active && current().size > 0,
  };
}

// How long nothing may be fetching or suspended before the gate opens. A resolved query often
// mounts a child whose own query only starts in the next commit, so "nothing pending" has to hold
// for a moment rather than a single check.
const QUIET_WINDOW = 50;

/**
 * Holds the first paint of the form until it has settled: no query of this renderer's QueryClient
 * fetching and no Suspense fallback mounted below, for QUIET_WINDOW ms - or until `timeout` ms
 * passed, whichever comes first. Until then the tree renders (so its queries run and its layout
 * exists, e.g. for a map measuring its container) but stays invisible and inert behind one loading
 * indicator, instead of showing labels first and values popping in one by one afterwards.
 *
 * Only the initial load is gated: once open, the gate stays open, so later fetches (a value
 * changed, a branch switched) behave as they always did. A nested renderer has its own gate; its
 * loading indicator is a LoadingFallback outside its own provider, so the outer gate waits for it.
 */
export function SettleGate({
  timeout,
  indicator,
  children,
}: {
  timeout: number;
  /** What shows while the gate is closed; undefined (or null) for the built-in spinner. */
  indicator: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(timeout <= 0);
  const [pending, setPending] = useState(0);
  const fetching = useAnyFetching(!open);
  // A request waiting for the user to allow its origin (helpers/requestGuard.ts) won't settle by
  // itself: the gate opens, so the question (RequestApprovalPanel) can be seen and answered.
  const waitingForUser = useRequestGuard().pending.length > 0;
  // Set while rendering, as React allows for a component's own state: it latches open.
  if (!open && waitingForUser) setOpen(true);

  const gate = useMemo(
    () => ({
      register: () => {
        setPending((count) => count + 1);
        return () => setPending((count) => count - 1);
      },
    }),
    [],
  );

  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => setOpen(true), timeout);
    return () => clearTimeout(timer);
  }, [open, timeout]);

  useEffect(() => {
    if (open || fetching || pending > 0) return;
    const timer = setTimeout(() => setOpen(true), QUIET_WINDOW);
    return () => clearTimeout(timer);
  }, [open, fetching, pending]);

  // The same two elements in both states (only their styles change), so opening never remounts
  // the form.
  return (
    <div
      className="st-settle-gate"
      style={open ? { display: "contents" } : { position: "relative" }}
      aria-busy={open ? undefined : true}
    >
      {!open && (
        <div className="st-settle-gate__indicator">
          <SettleIndicator>{indicator}</SettleIndicator>
        </div>
      )}
      <div
        className="st-settle-gate__content"
        style={open ? { display: "contents" } : { visibility: "hidden" }}
        aria-hidden={open ? undefined : true}
        inert={!open}
      >
        <settleGateContext.Provider value={open ? undefined : gate}>
          {children}
        </settleGateContext.Provider>
      </div>
    </div>
  );
}
