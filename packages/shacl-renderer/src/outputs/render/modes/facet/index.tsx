import { clsx } from "clsx";
import type { ModeProps } from "@/outputs/render/render.tsx";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Localized } from "@fluent/react";
import { RdfStore } from "rdf-stores";
import { diffQuads } from "@/helpers/diffQuads.ts";
import { ex } from "@/helpers/namespaces.ts";
import { getReactivity } from "@/helpers/reactiveRdfStore.ts";
import { createFilterShape, type FilterShape } from "@/facets/filterShape.ts";
import { filterShapeFromStore } from "@/collection/collectionQuery.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import NodeUIComponent from "@/outputs/render/modes/facet/NodeUIComponent.tsx";

type Props = ModeProps & {
  children?: React.ReactNode;
};

const FACET_CHANGE_DEBOUNCE_MS = 200;

/**
 * Facet mode's top-level wrapper (the counterpart to edit mode's EditModeWrapper). Owns the
 * generated filter shape for this session (structure/filterShape.ts) - created once and never
 * rebuilt, same "stable for the whole session" reasoning as EditModeWrapper's own dataGraph
 * snapshot - and hands it to the very same Environment.onSubmit callback edit mode uses, as a
 * SubmitResult (a fresh, non-reactive copy of the store, plus additions/deletions diffed against
 * its state right after creation - same diffQuads/fresh-store convention as EditModeWrapper's own
 * handleSubmit, so a caller doesn't need separate handling for either mode's output). Per
 * Environment.facetChangeMode: "live" (the default) calls onSubmit continuously, debounced the
 * same way ValidationContextProvider debounces live validation; "submit" instead renders an
 * explicit apply action (mirroring edit mode's own <form>/submit button) and only calls onSubmit
 * then.
 */
export default function FacetModeWrapper({ children, className }: Props) {
  const {
    facetChangeMode = "live",
    onSubmit,
    focusNode,
    filterGraph,
    filterShape: namedFilterShape,
  } = useEnvironment();

  // The generated shape's own identity: Environment.focusNode, when an embedder actually set one
  // (facet mode has no single focus node to render, so a real caller normally wouldn't - the
  // default placeholder value is the tell) - otherwise createFilterShape mints a fresh urn:uuid:,
  // so the returned shape always has a stable IRI rather than an anonymous blank node.
  //
  // A filter to open on (Environment.filterGraph, with Environment.filterShape naming its root -
  // e.g. a shape a previous session submitted, read back from storage) is seeded in first, so the
  // facets render the constraints it already holds and the embedder's own filtering starts from the
  // same place. Its own root IRI becomes this session's too, so both name the same shape; without
  // one there is nothing to seed and the fresh shape above stands.
  const [filterShape] = useState<FilterShape>(() => {
    const restored = filterGraph ? filterShapeFromStore(filterGraph, namedFilterShape) : undefined;
    const shape = createFilterShape(
      restored?.rootNode ??
        (focusNode.termType === "NamedNode" && !focusNode.equals(ex("focusNode"))
          ? focusNode
          : undefined),
    );
    if (restored) for (const quad of restored.store.getQuads()) shape.store.addQuad(quad);
    return shape;
  });

  // Captured once, right after the filter shape is created (createFilterShape seeds it with its own
  // root NodeShape triple, plus whatever filterGraph restored) - the baseline every later diffQuads
  // call compares against, so nothing present at the start ever shows up as a spurious "addition".
  const [originalQuads] = useState(() => filterShape.store.getQuads());

  const fire = () => {
    const finalQuads = filterShape.store.getQuads();
    const { additions, deletions } = diffQuads(originalQuads, finalQuads);

    const store = RdfStore.createDefault();
    for (const quad of finalQuads) store.addQuad(quad);

    onSubmit?.({ dataGraph: store, additions, deletions });
  };

  // Read by the live-mode subscription below, which persists across renders (it only restarts if
  // facetChangeMode/filterShape identity actually change) - always calling through this ref, not
  // closing over `fire` directly, keeps every firing using this render's latest onSubmit prop
  // instead of whichever one happened to be current when the subscription was first set up.
  const fireRef = useRef(fire);
  useLayoutEffect(() => {
    fireRef.current = fire;
  });

  useEffect(() => {
    if (facetChangeMode !== "live") return;

    let timeout: ReturnType<typeof setTimeout> | undefined;
    fireRef.current();

    const unsubscribe = getReactivity(filterShape.store)?.subscribe(
      [{ subject: null, predicate: null, object: null, graph: null }],
      () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => fireRef.current(), FACET_CHANGE_DEBOUNCE_MS);
      },
    );

    return () => {
      clearTimeout(timeout);
      unsubscribe?.();
    };
  }, [facetChangeMode, filterShape]);

  if (facetChangeMode === "submit") {
    const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      fire();
    };

    return (
      <form onSubmit={handleSubmit} className={clsx("st-facet-mode", className)}>
        <NodeUIComponent filterShape={filterShape} />
        {children}
        <div className="st-facet-mode--actions">
          <button className="st-button st-button--primary" type="submit">
            <Localized id="facet-mode-apply">Apply filters</Localized>
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className={clsx("st-facet-mode", className)}>
      <NodeUIComponent filterShape={filterShape} />
      {children}
    </div>
  );
}
