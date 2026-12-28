import type { Term } from "@rdfjs/types";
import { prefixedIriParts } from "@/helpers/prefixedIri.ts";
import Link from "@/outputs/render/components/Link/index.tsx";
import { PrefixedIri } from "@/outputs/render/components/PrefixedIri/index.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { termText } from "@/structure/tripleRows.ts";

/** A resource by its IRI, prefixed where a prefix is known: what a triple says, not a label. */
export default function ResourceName({ term }: { term: Term }) {
  const { sourcePrefixes } = useEnvironment();
  if (term.termType !== "NamedNode") {
    return <span className="st-triples-mode__term">{termText(term, sourcePrefixes)}</span>;
  }
  return (
    <Link className="st-triples-mode__term" href={term.value} title={term.value}>
      {prefixedIriParts(term, sourcePrefixes) ? (
        <PrefixedIri term={term} sourcePrefixes={sourcePrefixes} />
      ) : (
        term.value
      )}
    </Link>
  );
}
