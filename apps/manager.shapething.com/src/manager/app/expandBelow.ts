import type { MouseEvent } from "react";

// Ctrl + click (⌘ on a Mac, where Ctrl + click is the context menu) on the chevron of a
// tree's row opens everything below it. On the row's link it opens a new tab, as on any link.
const isMac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? "");

// The key as its hint names it (the message tree-expand-below).
export const expandBelowKey = isMac ? "⌘" : "Ctrl";

export const isExpandBelowClick = (event: MouseEvent) =>
  event.button === 0 && (isMac ? event.metaKey : event.ctrlKey);

// Whether a click in a <summary>, which its chevron is only a part of, is on the chevron
// (ExpandBelowHint).
export const isOnExpandBelowHint = (event: MouseEvent) =>
  (event.target as Element).closest(".st-expand-hint") !== null;
