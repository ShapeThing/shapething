import type { Term } from "@rdfjs/types";
import { createContext } from "react";

/**
 * What an embedder adds to list mode's items - see ShaclRendererProps. Not part of the
 * Environment: these are callbacks and UI state, so a new one only re-renders the list.
 */
export type ListBehavior = {
  // The item that is open, by its resource's IRI (a blank node by its id), and what to call when
  // another one is opened or it is closed (undefined) - so an embedder can keep it in its URL.
  // Without onOpenListItemChange the list keeps the open item itself.
  openListItem?: string;
  onOpenListItemChange?: (item: string | undefined) => void;
  // What an open item shows below it, e.g. the resource in a shape of its own with the embedder's
  // Edit and Delete buttons. Without it the items don't open.
  renderOpenListItem?: (resource: Term) => React.ReactNode;
  // Shown at the end of an open item's own row, e.g. the embedder's Edit and Delete buttons for it.
  renderListItemActions?: (resource: Term) => React.ReactNode;
  // Given, the items are picked rather than opened: each has a checkbox, and a shift-click picks
  // or unpicks every item between it and the one clicked before. By IRI, as openListItem.
  listSelection?: ReadonlySet<string>;
  onListSelectionChange?: (selection: Set<string>) => void;
};

export const listContext = createContext<ListBehavior>({});
