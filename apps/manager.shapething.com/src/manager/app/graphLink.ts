import { createContext } from "react";

// A link to another graph of the host's, such as the data graph a data model names with
// sh:dataGraph: where it is (for a modifier click) and how the host opens it in place.
export type GraphLink = (iri: string) => { href: string; open: () => void } | undefined;

export const GraphLinkContext = createContext<GraphLink | undefined>(undefined);
