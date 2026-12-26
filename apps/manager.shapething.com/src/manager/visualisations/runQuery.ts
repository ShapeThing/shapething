import type { NamedNode, Quad, Term } from "@rdfjs/types";
import type { BCP47 } from "@shapething/shacl-renderer";
import { createContext } from "react";
import type { RdfStore } from "rdf-stores";

export type Unpaired = { subject: Term; unpaired: [string, string] };

export type QueryResult = {
  // The columns: the variables of a SELECT query, or for a CONSTRUCT query the predicates of what it
  // makes, by their IRI, after rdf:subject (constructTable).
  variables: string[];
  // A variable without a value in a row is not in it.
  rows: Record<string, Term>[];
  // Of a CONSTRUCT query: the rows for some of the columns alone, or the thing that has several values
  // for two of those, where nothing says which belong together.
  rowsOf?: (columns: string[]) => Record<string, Term>[] | Unpaired;
  // Of a CONSTRUCT query: the triples it makes.
  triples?: Quad[];
  // What the graphs of the dataset say about IRIs of the result, each in its own name: at least the
  // types, domains and superclasses of each and of its classes, its labels (commonLabels), and which graphs
  // are ontologies or shapes graphs. For the links to their pages (datasetPages) and their names.
  describe: (iris: NamedNode[]) => Promise<RdfStore>;
};

// Runs a SELECT or CONSTRUCT query over the host's dataset: all of its graphs, unless the query names some with
// FROM. From the host, which has the other graphs. `languages`: those of the labels it finds
// (queryFunctions), most preferred first.
export type RunQuery = (query: string, languages: BCP47[]) => Promise<QueryResult>;

export const RunQueryContext = createContext<RunQuery | undefined>(undefined);
