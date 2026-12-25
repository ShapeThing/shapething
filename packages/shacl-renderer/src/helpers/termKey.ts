import type { Term } from "@rdfjs/types";

/** A string uniquely identifying a term's value - for dedup maps and cache/query keys. */
export function termKey(term: Term): string {
  if (term.termType === "Literal") {
    return `Literal|${term.value}|${term.datatype.value}|${term.language}`;
  }
  // A triple term's own `value` is empty: it is identified by its terms (it has no graph).
  if (term.termType === "Quad") {
    return `Quad|<<${[term.subject, term.predicate, term.object].map(termKey).join(" ")}>>`;
  }
  return `${term.termType}|${term.value}`;
}
