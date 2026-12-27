import React, { Suspense, startTransition, useEffect, useMemo, useRef, useState } from "react";
import type { Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { Loading } from "@/helpers/icons.tsx";
import { LoadingFallback } from "@/outputs/render/contexts/loadingIndicatorContext.tsx";
import {
  keepPreviousData,
  type QueryClient,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Environment, RawEnvironment } from "@/environment.ts";
import { defaultEnvironment } from "@/environment.ts";
import {
  runPreprocessors,
  runPreprocessorsDeduped,
  defaultPreprocessors,
  type Preprocessor,
} from "@/preprocess/index.ts";
import { getReactivity } from "@/helpers/reactiveRdfStore.ts";
import { environmentContext } from "@/outputs/render/contexts/environmentContext.tsx";
import ContentLanguageProvider from "@/outputs/render/contexts/ContentLanguageProvider.tsx";
import { Localized } from "@fluent/react";
import { noRefetch } from "@/helpers/noRefetch.ts";
import { liveSignature, type LiveProps } from "@/outputs/render/environmentProps.ts";
import { continueSession } from "@/outputs/render/rendererSession.ts";
import { resolveRdfSource } from "@/preprocess/resolveRdfSources.ts";
import type { RdfSource } from "@/types/RdfSource.ts";
import "./style.css";

type Props = Partial<RawEnvironment> & {
  preprocessors?: readonly Preprocessor[];
  children: React.ReactNode;
  instanceId: string;
  // Merged over the preprocessed Environment on every render - see environmentProps.ts. Identity
  // props are only read once per mount: ShaclRenderer remounts this provider (via `key`) when one
  // changes, since dataGraph becomes a live store widgets edit in place. The one exception is a
  // reactive shapesGraph (see reactiveRdfStore.ts) written to in place: the same store, so no
  // remount, but every write re-preprocesses - see PreprocessedEnvironmentProvider.
  liveProps?: LiveProps;
  // The QueryClient of the mount this one replaces, when only the focusNode changed: its results
  // carry over if the graphs come out of preprocessing the same - see rendererSession.ts.
  previousClient?: QueryClient;
};

export default function EnvironmentContextProvider({
  children,
  preprocessors,
  instanceId,
  liveProps,
  previousClient,
  ...props
}: Props) {
  const steps = preprocessors ?? defaultPreprocessors;
  const [initialEnvironment] = useState<RawEnvironment>(
    () => ({ ...defaultEnvironment, ...props }) as RawEnvironment,
  );

  // A reactive dataGraph (made with makeReactive() by the caller) is the caller's live store: used
  // as-is from the first preprocessing pass on, never copied (see RawEnvironment.dataGraph). It is
  // the same object on every render, so it never changes the identity key either - writes to it
  // reach the mounted form through its own subscriptions (useReactiveRead and friends).
  const liveDataGraph =
    initialEnvironment.dataGraph instanceof RdfStore && getReactivity(initialEnvironment.dataGraph)
      ? initialEnvironment.dataGraph
      : undefined;

  const run = (keepDataGraph: RdfStore | undefined = liveDataGraph): Promise<Environment> =>
    keepDataGraph
      ? runPreprocessors(initialEnvironment, steps, { keepDataGraph })
      : // A deduped run may be shared with another caller (its key leaves live props out), and
        // the callbacks are the live props liveProps doesn't carry - so this renderer's own are put
        // back.
        runPreprocessorsDeduped(initialEnvironment, steps).then((environment) => ({
          ...environment,
          onSubmit: initialEnvironment.onSubmit,
          onDirtyChange: initialEnvironment.onDirtyChange,
        }));

  return (
    <Suspense fallback={<EnvironmentLoading />}>
      <PreprocessedEnvironmentProvider
        id={instanceId}
        run={run}
        shapesGraph={initialEnvironment.shapesGraph}
        // Missing shapes are generated from the data: a predicate it gains later needs them again.
        watchDataGraph={initialEnvironment.enableMissingShapesGeneration}
        liveProps={liveProps}
        previousClient={previousClient}
      >
        {children}
      </PreprocessedEnvironmentProvider>
    </Suspense>
  );
}

// Everything in a renderer's query cache is derived from its Environment's shapes (widget picks,
// active branches, option lookups, ...) except these - they're either the Environment itself or
// don't depend on it.
const SHAPE_INDEPENDENT_QUERIES = new Set([
  "preprocess-environment",
  "live-graph",
  "l10n-bundles",
  "mode-component",
  "iconify-search",
  "address-search",
  "lov-term-search",
]);

// How long a burst of shapesGraph writes (one gesture on the renderer editing that store is often
// several quads) is coalesced into one re-preprocessing pass.
const SHAPES_WRITE_DEBOUNCE_MS = 100;

function EnvironmentLoading() {
  return (
    <LoadingFallback>
      <div className="st-environment-context-provider__loading">
        <Localized id="loading" />
        <Loading />
      </div>
    </LoadingFallback>
  );
}

// What addMissingShapes generates properties from: the predicates the data uses, and those of the
// focus node itself (st:missingPropertiesGroup and untargeted root shapes go by the focus node
// alone) - a predicate that also occurs on another resource is still gone from the focus node.
const missingShapesSignature = (store: RdfStore, focusNode: Term | undefined) => {
  const predicates = new Set(store.getQuads().map((quad) => quad.predicate.value));
  const focusPredicates =
    focusNode?.termType === "NamedNode" || focusNode?.termType === "BlankNode"
      ? new Set(store.getQuads(focusNode).map((quad) => quad.predicate.value))
      : new Set<string>();
  return [...[...predicates].sort(), "|", ...[...focusPredicates].sort()].join(" ");
};

/**
 * Preprocesses the Environment once per mount - and, when shapesGraph is a reactive store, again
 * after every write to it. The rest of the renderer treats shapesGraph as read-only for an
 * Environment's lifetime (structure/memo.ts, scoring's and validation's WeakMaps are all keyed on
 * its identity), so a shapes write isn't tracked per component: it yields a whole new
 * Environment, whose freshly resolved shapesGraph invalidates each of those caches by itself. The
 * tree stays mounted and reconciles by elementKey.ts's keys, and the live dataGraph - with its
 * edits, subscriptions and undo history - is carried over as-is.
 *
 * The re-run keeps showing the previous Environment (placeholderData) until the new one has
 * resolved, instead of falling back to "Loading".
 *
 * Not a suspending query: React holds back revealing suspended content until 300ms after its
 * fallback appeared, so on a first load that preprocesses sooner the form would wait for nothing.
 * A plain loading state commits as soon as the Environment is in.
 *
 * With enableMissingShapesGeneration (`watchDataGraph`) the shapes depend on the data too - the
 * caller's reactive dataGraph, or else the renderer's own copy of a plain one, which is what its
 * widgets write to (st:AddPropertyGroup adding a property no shape has, for one). Once a burst of
 * data writes has settled and the data - or the focus node itself - gains a predicate (data that
 * arrives later, a value of a new property) or loses its last value of one, the Environment is
 * preprocessed again the same way: a new predicate gets its generated property, and a generated
 * property whose predicate is gone is not generated again, so its field goes too. Every run starts
 * from the caller's own shapesGraph, so a property shape someone wrote always stays. Writes to
 * predicates already there change no shape and re-run nothing.
 */
function PreprocessedEnvironmentProvider({
  id,
  children,
  run,
  shapesGraph,
  watchDataGraph,
  liveProps,
  previousClient,
}: {
  id: string;
  children: React.ReactNode;
  run: (keepDataGraph?: RdfStore) => Promise<Environment>;
  shapesGraph: RawEnvironment["shapesGraph"];
  watchDataGraph?: boolean;
  liveProps?: LiveProps;
  previousClient?: QueryClient;
}) {
  const queryClient = useQueryClient();
  const [shapesRevision, setShapesRevision] = useState(0);
  const currentRef = useRef<Environment>(undefined);

  useEffect(() => {
    const reactivity = shapesGraph instanceof RdfStore ? getReactivity(shapesGraph) : undefined;
    if (!reactivity) return;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const wildcard = { subject: null, predicate: null, object: null, graph: null };
    const unsubscribe = reactivity.subscribe([wildcard], () => {
      clearTimeout(timeout);
      timeout = setTimeout(
        () => startTransition(() => setShapesRevision((revision) => revision + 1)),
        SHAPES_WRITE_DEBOUNCE_MS,
      );
    });
    return () => {
      clearTimeout(timeout);
      unsubscribe();
    };
  }, [shapesGraph]);

  const { data: preprocessed } = useQuery({
    queryKey: ["preprocess-environment", id, shapesRevision],
    ...noRefetch,
    placeholderData: keepPreviousData,
    throwOnError: true,
    queryFn: async () => {
      const current = currentRef.current;
      if (!current) return continueSession(queryClient, previousClient, await run());
      try {
        return continueSession(queryClient, undefined, await run(current.dataGraph));
      } catch (error) {
        // A shape half-way through being edited may not preprocess (yet) - keep showing the last
        // one that did rather than replacing the whole form with an error.
        console.warn("[shacl-renderer] Re-preprocessing the changed shapesGraph failed:", error);
        return current;
      }
    },
  });

  // The renderer's own dataGraph: the caller's when it is reactive, else the reactive copy
  // preprocessing made - carried over by every re-run, so this subscription outlives them.
  const dataGraph = watchDataGraph ? preprocessed?.dataGraph : undefined;
  const focusNode = preprocessed?.focusNode;
  useEffect(() => {
    const reactivity = dataGraph ? getReactivity(dataGraph) : undefined;
    if (!dataGraph || !reactivity) return;
    let known = missingShapesSignature(dataGraph, focusNode);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const wildcard = { subject: null, predicate: null, object: null, graph: null };
    const unsubscribe = reactivity.subscribe([wildcard], () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        const current = missingShapesSignature(dataGraph, focusNode);
        const changed = current !== known;
        known = current;
        if (changed) startTransition(() => setShapesRevision((revision) => revision + 1));
      }, SHAPES_WRITE_DEBOUNCE_MS);
    });
    return () => {
      clearTimeout(timeout);
      unsubscribe();
    };
  }, [dataGraph, focusNode]);

  // Once the tree has rendered with the new Environment (children's effects - and with them their
  // queries' latest options - run before this one), refresh everything derived from the previous
  // shapes: refetched in the background while still showing the old result where mounted, dropped
  // where not (noRefetch's refetchOnMount: false would otherwise hand a later mount the stale one).
  useEffect(() => {
    if (!preprocessed) return;
    const previous = currentRef.current;
    currentRef.current = preprocessed;
    if (!previous || previous === preprocessed) return;
    const predicate = ({ queryKey }: { queryKey: readonly unknown[] }) =>
      !SHAPE_INDEPENDENT_QUERIES.has(queryKey[0] as string);
    // Not one that is fetching: one run with fetchQuery (inside another query, see
    // useSlotResolution) has no observer, so it counts as inactive, and removed it would never
    // settle the query awaiting it.
    queryClient.removeQueries({
      predicate: (query) => predicate(query) && query.state.fetchStatus !== "fetching",
      type: "inactive",
    });
    queryClient.invalidateQueries({ predicate, refetchType: "active" });
    queryClient.removeQueries({
      queryKey: ["preprocess-environment", id],
      predicate: ({ queryKey }) => queryKey[2] !== shapesRevision,
    });
  }, [preprocessed, queryClient, id, shapesRevision]);

  const filterGraph = useLiveGraph(liveProps?.filterGraph, preprocessed?.corsProxyUrl);
  const highlightGraph = useLiveGraph(liveProps?.highlightGraph, preprocessed?.corsProxyUrl);
  const environment = useMemo(
    () =>
      preprocessed && liveProps
        ? { ...preprocessed, ...liveProps, filterGraph, highlightGraph }
        : preprocessed,
    [preprocessed, liveProps, filterGraph, highlightGraph],
  );

  // The first filter graph that has to load: rendering unfiltered meanwhile would flash every
  // resource. A later one keeps the previous filter while it loads (see useLiveGraph).
  if (!environment || (liveProps?.filterGraph !== undefined && !filterGraph)) {
    return <EnvironmentLoading />;
  }
  return (
    <environmentContext.Provider value={environment}>
      <ContentLanguageProvider>{children}</ContentLanguageProvider>
    </environmentContext.Provider>
  );
}

/**
 * Environment.filterGraph or highlightGraph from the live prop: a store as is (by identity, so a
 * facet form's live filter narrows at once), any other RdfSource loaded into one - the previous graph
 * staying in place while it loads.
 */
function useLiveGraph(source: RdfSource | undefined, corsProxyUrl: string | undefined) {
  const store = source instanceof RdfStore ? source : undefined;
  const { data } = useQuery({
    queryKey: ["live-graph", liveSignature({ filterGraph: source }), corsProxyUrl],
    ...noRefetch,
    placeholderData: keepPreviousData,
    throwOnError: true,
    enabled: source !== undefined && !store,
    queryFn: () => resolveRdfSource(source!, new Map(), corsProxyUrl),
  });
  if (source === undefined) return undefined;
  return store ?? data;
}
