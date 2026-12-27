import { useContext, useState } from "react";
import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { environmentContext } from "@/outputs/render/contexts/environmentContext.tsx";
import type { GroupUIElement } from "@/structure/GroupUIElement.ts";
import { hasHighlight } from "@/structure/highlight.ts";

/**
 * Which of a family's `tabs` is active, and how to pick another. A manual pick wins once made, as
 * long as it belongs to this family; else the first tab. In view mode a new
 * Environment.highlightGraph opens the tab that holds what it marks, until the next pick.
 */
export function usePinnedTab(tabs: readonly GroupUIElement[]) {
  const environment = useContext(environmentContext);
  const highlightGraph = environment?.mode === "view" ? environment.highlightGraph : undefined;
  const [pinned, setPinned] = useState<{ tab: Term | undefined; highlightGraph?: RdfStore }>();

  const picked = tabs.find((tab) => tab.node.equals(pinned?.tab));
  const highlighted =
    highlightGraph && !(picked && pinned?.highlightGraph === highlightGraph)
      ? tabs.find((tab) => hasHighlight(tab, highlightGraph))
      : undefined;

  return [
    (highlighted ?? picked ?? tabs[0])?.node,
    (tab: Term | undefined) => setPinned({ tab, highlightGraph }),
  ] as const;
}
