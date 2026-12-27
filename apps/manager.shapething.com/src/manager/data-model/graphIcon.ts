import type { NamedNode, Quad } from "@rdfjs/types";
import { factory } from "./rdf.ts";

const icon = factory.namedNode("http://shapething.com/icon");
const iconify = "https://iconify.design";

// The icon a graph gives itself: the name of its st:icon in Iconify, such as "mdi:chef-hat". It becomes
// part of a URL (GraphIcon), so anything that is not such a name is left out.
export function graphIcon(quads: Iterable<Quad>, graph: NamedNode): string | undefined {
  for (const { subject, predicate, object } of quads) {
    if (
      subject.equals(graph) &&
      predicate.equals(icon) &&
      object.termType === "Literal" &&
      object.datatype.value === iconify &&
      /^[a-z0-9-]+:[a-z0-9-]+$/.test(object.value)
    ) {
      return object.value;
    }
  }
}
