import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { factory } from "@/helpers/factory.ts";
import { rdf, sh, shui, st } from "@/helpers/namespaces.ts";

/** The property shapes of `nodeShapes` with the st:FacetRole: what to find such a node by. */
export function facetRoleProperties(
  nodeShapes: Quad_Subject[],
  shapesGraph: RdfStore,
): Quad_Subject[] {
  return dedupeTerms(
    nodeShapes
      .flatMap((nodeShape) => shapesGraph.getQuads(nodeShape, sh("property")))
      .map((quad) => quad.object)
      .filter(
        (property) =>
          shapesGraph.getQuads(property as Quad_Subject, shui("propertyRole"), st("FacetRole"))
            .length > 0,
      ),
  ) as Quad_Subject[];
}

/**
 * A shape for facet mode to pick a value of `classes` with: their instances as its targets, and
 * `properties` (see facetRoleProperties) as its facets. The shapes describing a property's values
 * can't be used for that themselves: one that is only pointed at by sh:node has no target, so facet
 * mode wouldn't know which nodes to count. In a copy of `shapesGraph`, which stays as it is.
 */
export function valueFacetShape(
  properties: Quad_Subject[],
  classes: readonly Term[],
  shapesGraph: RdfStore,
): { shapesGraph: RdfStore; nodeShape: NamedNode } {
  const copy = RdfStore.createDefault();
  for (const quad of shapesGraph.readQuads()) copy.addQuad(quad);
  const nodeShape = factory.namedNode(`urn:shapething:facets:${crypto.randomUUID()}`);
  copy.addQuad(factory.quad(nodeShape, rdf("type"), sh("NodeShape")));
  for (const classIri of classes) {
    copy.addQuad(factory.quad(nodeShape, sh("targetClass"), classIri as NamedNode));
  }
  for (const property of properties) {
    copy.addQuad(factory.quad(nodeShape, sh("property"), property));
  }
  return { shapesGraph: copy, nodeShape };
}
