import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Quad_Subject } from "@rdfjs/types";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { RdfStore } from "rdf-stores";
import { noRefetch } from "@/helpers/noRefetch.ts";
import { termKey } from "@/helpers/termKey.ts";
import { contentLanguageContext } from "@/outputs/render/contexts/contentLanguageContext.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import {
  conditionallyDeactivatedShapes,
  deactivatedShapesForFocusNode,
  readDeactivationDependencies,
} from "@/resolution/deactivation.ts";

const NONE: ReadonlySet<string> = new Set();

/**
 * Live sh:deactivated node expressions: which shapes in `shapesGraph` are deactivated for
 * `focusNode` right now, as termKeys - the sh:deactivated counterpart of useTargetWhereFragments,
 * built the same way. Callers pass the set into NodeUIElementOptions.deactivatedShapes, so a
 * deactivated shape's property shapes drop out of the form (and out of the co-path merges, e.g.
 * their sh:order) while another's come in.
 *
 * Re-evaluated whenever a write could change an outcome: the tracked read below walks each
 * expression over dataGraph from focusNode (resolution/deactivation.ts's
 * readDeactivationDependencies), so every triple an expression reads is a watched pattern. When a
 * read can't be pinned down it falls back to broad tracking (any write with focusNode as
 * subject/object), like useTargetWhereFragments does. The renderer-context functions
 * (st:prefersLanguageIn, st:editsLanguageIn) are part of the query key, so switching the interface
 * or content language re-evaluates too.
 *
 * A shapes graph with no expression-valued sh:deactivated (the common case) skips all of this.
 * Until the first evaluation resolves the set is empty - every shape active - just as no
 * sh:targetWhere fragment is attached before its first check.
 */
export function useDeactivatedShapes(
  shapesGraph: RdfStore,
  dataGraph: RdfStore,
  focusNode: Quad_Subject,
): ReadonlySet<string> {
  const conditional = useMemo(() => conditionallyDeactivatedShapes(shapesGraph), [shapesGraph]);
  const hasConditional = conditional.length > 0;
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  // Not every mode renders inside a ContentLanguageProvider (view mode, a report): there the
  // st:editsLanguageIn calls are simply false.
  const contentLanguage = useContext(contentLanguageContext)?.activeLanguage;

  const counterRef = useRef(0);
  const revision = useReactiveRead(dataGraph, `deactivated-shapes@${focusNode.value}`, () => {
    if (!hasConditional) return 0;
    if (!readDeactivationDependencies(conditional, focusNode, dataGraph)) {
      dataGraph.getQuads(focusNode);
      dataGraph.getQuads(null, null, focusNode);
    }
    return ++counterRef.current;
  });

  const { data } = useQuery({
    queryKey: [
      "deactivated-shapes",
      focusNode.value,
      revision,
      activeInterfaceLanguage,
      contentLanguage,
    ],
    queryFn: () =>
      deactivatedShapesForFocusNode(focusNode, shapesGraph, dataGraph, {
        interfaceLanguage: activeInterfaceLanguage,
        contentLanguage,
      }),
    enabled: hasConditional,
    // See useTargetWhereFragments: without this every revision starts with `data: undefined`,
    // flashing every deactivated shape's fields back in until the re-evaluation resolves.
    placeholderData: keepPreviousData,
    ...noRefetch,
  });

  // Stabilizes the returned set's reference across revisions with the same outcome, since callers
  // feed it into the useMemo that builds the node's whole element tree. Adjusted during render, as
  // useTargetWhereFragments does.
  const resolved = useMemo(() => (data ?? []).map(termKey).sort(), [data]);
  const signature = resolved.join("|");
  const [stable, setStable] = useState<{
    signature: string;
    value: ReadonlySet<string>;
  }>({
    signature: "",
    value: NONE,
  });
  let deactivated = stable.value;
  if (signature !== stable.signature) {
    deactivated = new Set(resolved);
    setStable({ signature, value: deactivated });
  }

  // Logs whenever a shape gets deactivated or activated again, so a form change driven by an
  // expression rather than a widget interaction is still visible - silent on the first result.
  const previousRef = useRef<ReadonlySet<string> | undefined>(undefined);
  useEffect(() => {
    if (data === undefined) return;
    const previous = previousRef.current;
    if (previous !== undefined) {
      const nowDeactivated = [...deactivated].filter((key) => !previous.has(key));
      const nowActivated = [...previous].filter((key) => !deactivated.has(key));
      if (nowDeactivated.length > 0 || nowActivated.length > 0) {
        console.log(
          `[shacl-renderer] sh:deactivated shapes changed for focus node <${focusNode.value}>`,
          { deactivated: nowDeactivated, activated: nowActivated },
        );
      }
    }
    previousRef.current = deactivated;
  }, [data, deactivated, focusNode]);

  return deactivated;
}
