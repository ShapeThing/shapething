import { type RefObject, useEffect } from "react";
import { useSettled } from "@/outputs/render/contexts/loadingIndicatorContext.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";

/**
 * Brings the first value that Environment.highlightGraph marks into view, and opens the collapsed
 * groups that any of them is in - once the form shows, and again for every new highlightGraph. (A
 * tab one is in opens by itself: usePinnedTab.)
 */
export function useRevealHighlight(root: RefObject<HTMLElement | null>) {
  const { highlightGraph } = useEnvironment();
  const settled = useSettled();
  useEffect(() => {
    if (!highlightGraph || !settled) return;
    const marked = [...(root.current?.querySelectorAll("[data-highlight]") ?? [])];
    for (const element of marked) {
      for (
        let group = element.closest("details");
        group && root.current?.contains(group);
        group = group.parentElement?.closest("details") ?? null
      ) {
        group.open = true;
      }
    }
    marked[0]?.scrollIntoView({ block: "center" });
  }, [root, highlightGraph, settled]);
}
