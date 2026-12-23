import { bestByLanguage } from "@/helpers/bestByLanguage.ts";
import { localName } from "@/helpers/localName.ts";
import { sh, st } from "@/helpers/namespaces.ts";
import { listHeadPath } from "@/structure/paths/listPath.ts";
import { parsePropertyPath } from "@/structure/paths/parsePropertyPath.ts";
import type { NamedNode } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";

const listPropertyName = (shapesGraph: RdfStore, shape: NamedNode): string | null | undefined => {
  if (shapesGraph.getQuads(shape, st("memberShape")).length === 0) return undefined;
  const path = parsePropertyPath(shape, shapesGraph);
  const listPath = path && listHeadPath(path);
  return listPath?.type === "predicate" ? localName(listPath.predicate) : undefined;
};

export const getCodeIdentifier = (shapesGraph: RdfStore, shape: NamedNode): string => {
  return (
    shapesGraph.getQuads(shape, sh("codeIdentifier"))[0]?.object.value ??
    // For property shapes with a predicate path only
    localName(shapesGraph.getQuads(shape, sh("path"))[0]?.object) ??
    // ... or a SHACL 1.0 list path, named after the property holding the list, like sh:memberShape
    listPropertyName(shapesGraph, shape) ??
    // Code identifiers must be stable regardless of the reader's UI language, so sh:name is
    // always resolved in English rather than by whatever languages the current viewer prefers.
    bestByLanguage(
      shapesGraph.getQuads(shape, sh("name")).map((quad) => quad.object),
      ["en"],
    )?.value ??
    localName(shape)
  );
};
