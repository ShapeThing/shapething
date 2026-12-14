import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import type { ValidateResult } from "shacl-engine";
import { sh, shui } from "@/helpers/namespaces.ts";
import { findDynamicInSubjects } from "@/structure/dynamicIn.ts";
import { parsePathNode } from "@/structure/paths/parsePropertyPath.ts";
import { toSparql } from "@/structure/paths/toSparql.ts";

const SERVICE = /\bSERVICE\b/i;

/**
 * Every property shape (by IRI/blank node id) whose values come from a remote endpoint - a
 * shui:searchQuery or dynamic `sh:in [ sh:select ]` that reaches out via SERVICE, plus the
 * property shapes sharing its path under the same parent shape. Such a value
 * (e.g. a DBpedia philosopher, a TOOI concept) is described on that endpoint, not in the local
 * dataGraph, so value-node constraints that inspect its own triples (sh:class, sh:node) can never
 * pass locally - see withoutUncheckableRemoteValueResults.
 */
export function federatedPropertyShapes(shapesGraph: RdfStore): Set<string> {
  const federated: Term[] = [];

  for (const quad of shapesGraph.getQuads(null, shui("searchQuery"))) {
    if (quad.object.termType === "Literal" && SERVICE.test(quad.object.value)) {
      federated.push(quad.subject);
    }
  }

  for (const subject of findDynamicInSubjects(shapesGraph)) {
    const list = shapesGraph.getQuads(subject, sh("in"))[0].object;
    const select = shapesGraph.getQuads(list, sh("select"))[0].object;
    if (SERVICE.test(select.value)) federated.push(subject);
  }

  const shapes = new Set(federated.map((shape) => shape.value));

  // A property shape sharing its path with a federated one, under the same parent shape, constrains
  // the same logical property (see childrenForShape.ts) - so the same remote values. E.g. a
  // profile's own skos:broadMatch shape carrying sh:class skos:Concept, next to a separate shape
  // that only adds shui:searchQuery for that path.
  for (const shape of federated) {
    const key = pathKeyOf(shape, shapesGraph);
    if (key === undefined) continue;
    for (const { subject: parent } of shapesGraph.getQuads(null, sh("property"), shape)) {
      for (const { object: sibling } of shapesGraph.getQuads(parent, sh("property"))) {
        if (pathKeyOf(sibling, shapesGraph) === key) shapes.add(sibling.value);
      }
    }
  }

  return shapes;
}

function pathKeyOf(propertyShape: Term, shapesGraph: RdfStore): string | undefined {
  const pathNode = shapesGraph.getQuads(propertyShape, sh("path"))[0]?.object;
  if (!pathNode) return undefined;
  try {
    return toSparql(parsePathNode(pathNode, shapesGraph));
  } catch {
    // A malformed sh:path matches nothing.
    return undefined;
  }
}

// Value-node constraints that inspect the value's own triples.
const VALUE_DESCRIPTION_COMPONENTS = [
  sh("ClassConstraintComponent"),
  sh("NodeConstraintComponent"),
];

/**
 * `results` minus the sh:class/sh:node results on a federated property's (see
 * federatedPropertyShapes) values that aren't described in `dataGraph` at all - such a value lives
 * on its remote endpoint, so those constraints would fail on it no matter what it is. A value whose
 * triples were copied into dataGraph is still validated as usual, and membership itself is still
 * checked against the endpoint by validateDynamicInProperties.
 */
export function withoutUncheckableRemoteValueResults(
  results: ValidateResult[],
  federatedShapes: Set<string>,
  dataGraph: RdfStore,
): ValidateResult[] {
  return results.filter((result) => {
    const value = result.value?.term;
    return !(
      value?.termType === "NamedNode" &&
      federatedShapes.has(result.shape.ptr.term.value) &&
      VALUE_DESCRIPTION_COMPONENTS.some((component) =>
        result.constraintComponent?.equals(component),
      ) &&
      dataGraph.getQuads(value).length === 0
    );
  });
}
