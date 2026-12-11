import type { NamedNode } from "@rdfjs/types";
import { prefixedIriParts } from "@/helpers/prefixedIri.ts";

/**
 * helpers/prefixedIri.ts's prefixedIri() rendered as markup, with the prefix and local name in
 * separately styleable spans (see theme/index.css) - for display only; string contexts (SPARQL,
 * text labels) must use prefixedIri() itself. Kept out of helpers/prefixedIri.ts so code without
 * UI (structure/, the tools entry) never imports JSX and React.
 */
export function PrefixedIri({
  term,
  sourcePrefixes,
}: {
  term: NamedNode;
  sourcePrefixes?: Record<string, string>;
}) {
  const parts = prefixedIriParts(term, sourcePrefixes);
  if (!parts) return null;
  return (
    <span className="st-prefixed-iri">
      <span className="st-prefixed-iri__prefix">{parts.alias}</span>
      <span className="st-prefixed-iri__local">{parts.localName}</span>
    </span>
  );
}
