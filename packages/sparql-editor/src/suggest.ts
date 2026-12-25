import type { Literal, NamedNode } from "@rdfjs/types";
import type { Known } from "./analyse.ts";

// The term that is being typed, for a host to suggest from its data.
export type SuggestRequest = {
  // A graph (GRAPH, FROM), or the part of a triple.
  position: "graph" | "subject" | "predicate" | "value";
  // What is typed of it so far, to look for in names and IRIs: the local name of a prefixed name.
  text: string;
  // The namespace of the prefix that is typed: only terms in it fit.
  namespace?: string;
  // A quote is typed: only literals fit.
  literal?: boolean;
  // What the query says elsewhere: of the thing itself, or for a predicate or a value of its subject.
  about: Known;
  // For a value: the property it is of, unless that is a variable.
  predicate?: string;
  // The graphs the pattern is about, by GRAPH or FROM; all of them without.
  graphs?: string[];
  // Aborted when something else is typed.
  signal: AbortSignal;
};

export type Suggestion = {
  term: NamedNode | Literal;
  // What people call it.
  label?: string;
  description?: string;
  // How many times it is used.
  count?: number;
};

// The terms that fit, the best one first. The editor shows them as they are: it filters nothing.
export type Suggest = (request: SuggestRequest) => Promise<Suggestion[]>;
