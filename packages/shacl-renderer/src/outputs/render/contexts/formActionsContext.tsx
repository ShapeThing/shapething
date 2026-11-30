import { createContext } from "react";

/**
 * ShaclRendererProps.formActions: the embedder's own buttons in edit mode's footer, before the
 * submit button - e.g. a Delete for the resource being edited. Not part of the Environment: new
 * actions only re-render the footer.
 */
export const formActionsContext = createContext<React.ReactNode>(null);
