import type { Term } from "@rdfjs/types";
import { termKey } from "@/helpers/termKey.ts";
import type { Classification } from "./index.tsx";

/**
 * The classifications left after dropping those in `hidden` (by term) - Environment.hiddenClassifications,
 * e.g. the one concept scheme an embedder has loaded as its whole context, whose skos:inScheme chip
 * would otherwise repeat on every value. Exported for a host that draws its own chips (the SHACL
 * manager's hierarchy tree) so it hides exactly the values every value display does. Returns the
 * input unchanged when nothing is hidden.
 */
export function visibleClassifications(
  classifications: Classification[],
  hidden: readonly Term[] = [],
): Classification[] {
  if (hidden.length === 0) return classifications;
  const keys = new Set(hidden.map(termKey));
  return classifications.filter(({ term }) => !keys.has(termKey(term)));
}
