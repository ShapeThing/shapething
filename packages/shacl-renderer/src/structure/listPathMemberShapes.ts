import type { NamedNode, Quad, Quad_Subject } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { hashString } from "@/helpers/hashString.ts";
import { rdf, sh, shui, st } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import { listHeadPath } from "@/structure/paths/listPath.ts";
import { parsePropertyPath } from "@/structure/paths/parsePropertyPath.ts";

// What a property shape says about the property as a whole, rather than about each of its values:
// left off the derived member shape. Everything else (sh:datatype, sh:node, shui:editor, ...)
// describes one value, which here is one member of the list.
const PROPERTY_LEVEL = new Set(
  [
    rdf("type"),
    sh("path"),
    sh("name"),
    sh("description"),
    sh("codeIdentifier"),
    sh("order"),
    sh("group"),
    sh("minCount"),
    sh("maxCount"),
    sh("uniqueLang"),
    sh("qualifiedValueShape"),
    sh("qualifiedMinCount"),
    sh("qualifiedMaxCount"),
    sh("qualifiedValueShapesDisjoint"),
    sh("severity"),
    sh("message"),
    sh("deactivated"),
    sh("targetClass"),
    sh("targetNode"),
    sh("targetSubjectsOf"),
    sh("targetObjectsOf"),
    sh("targetWhere"),
    sh("target"),
    shui("propertyRole"),
    st("cssClass"),
  ].map((predicate) => predicate.value),
);

/**
 * The quads that make a property shape with a SHACL 1.0 list path (see listHeadPath) render, read
 * and write as a sh:memberShape property: a derived member shape holding the shape's own per-value
 * constraints, linked with st:memberShape, and the sh:minCount/sh:maxCount as list lengths.
 *
 * They are st: terms, next to the untouched shape, on purpose: validation keeps validating exactly
 * the shape as authored (its value nodes are the members, sh:minCount counts distinct ones), while
 * PropertyUIElement.get() falls back from sh:memberShape to st:memberShape (see orderedValues.ts)
 * and its values are read and written as the list's head (see PropertyUIElement.propertyPath).
 *
 * Shapes that already declare sh:memberShape (a list of lists) or derive their values (sh:values)
 * are left alone, as are shapes handled before.
 */
export function listPathMemberShapeQuads(shapesGraph: RdfStore): Quad[] {
  // Without an rdf:rest* step no path walks a list - the usual case, answered without parsing any.
  if (shapesGraph.countQuads(null, sh("zeroOrMorePath"), rdf("rest")) === 0) return [];

  const quads: Quad[] = [];
  for (const { subject: shape } of shapesGraph.getQuads(null, sh("path"))) {
    const has = (predicate: NamedNode) => shapesGraph.getQuads(shape, predicate).length > 0;
    if (has(sh("memberShape")) || has(st("memberShape")) || has(sh("values"))) continue;
    if (!isListPathShape(shape, shapesGraph)) continue;

    // Named after the shape, so the same shapes always give the same graph (see internGraph.ts).
    const member = factory.blankNode(`member-shape-${hashString(termKey(shape))}`);
    quads.push(factory.quad(shape, st("memberShape"), member));
    for (const quad of shapesGraph.getQuads(shape)) {
      if (quad.predicate.equals(sh("minCount")))
        quads.push(factory.quad(shape, st("minListLength"), quad.object));
      if (quad.predicate.equals(sh("maxCount")))
        quads.push(factory.quad(shape, st("maxListLength"), quad.object));
      if (!PROPERTY_LEVEL.has(quad.predicate.value))
        quads.push(factory.quad(member, quad.predicate, quad.object));
    }
  }
  return quads;
}

function isListPathShape(shape: Quad_Subject, shapesGraph: RdfStore): boolean {
  try {
    const path = parsePropertyPath(shape, shapesGraph);
    return path !== null && listHeadPath(path) !== undefined;
  } catch {
    // A malformed sh:path is reported where the shape is used.
    return false;
  }
}

/** Adds listPathMemberShapeQuads to `shapesGraph` in place - only for a store the caller owns. */
export function addListPathMemberShapes(shapesGraph: RdfStore): void {
  for (const quad of listPathMemberShapeQuads(shapesGraph)) shapesGraph.addQuad(quad);
}
