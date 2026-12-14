import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { sh } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";

/**
 * Whether `shape` is deactivated - a deactivated shape is never evaluated. That is a
 * `sh:deactivated true`, or a shape in `deactivated`: the shapes whose sh:deactivated node
 * expression currently gives true for the focus node, as termKeys (see
 * resolution/deactivation.ts's deactivatedShapesForFocusNode, and useDeactivatedShapes in a render
 * tree). Without that set an expression-valued sh:deactivated leaves the shape active - which is
 * what the non-render outputs (rdf-to-js, the astro loader) and validation do, as they do for
 * sh:targetWhere fragments.
 */
export function isDeactivated(
  shape: Term,
  shapesGraph: RdfStore,
  deactivated?: ReadonlySet<string>,
): boolean {
  if (deactivated?.has(termKey(shape))) return true;
  return shapesGraph
    .getQuads(shape, sh("deactivated"), null)
    .some((quad) => quad.object.value === "true");
}
