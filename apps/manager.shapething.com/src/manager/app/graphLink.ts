import { createContext } from "react";

// A link to another graph of the host's, such as the data graph a data model names with
// sh:dataGraph: where it is (for a modifier click) and how the host opens it in place. With a
// `page`, a path of the manager's own (such as resourcePath's), the graph opens on that page instead
// of its start page: a resource described in that graph opens there.
export type GraphLink = (
  iri: string,
  page?: string,
) => { href: string; open: () => void } | undefined;

export const GraphLinkContext = createContext<GraphLink | undefined>(undefined);
