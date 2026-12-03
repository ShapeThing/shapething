import { owl, rdf, rdfs, type ShaclRendererProps } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useCallback } from "react";
import { useHref, useNavigate } from "react-router";
import { placementOf } from "../app/navigation/navigation.ts";
import { classPath } from "../app/paths.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { factory } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";

// A named class the Knowledge perspective has a page for: declared the ways classHierarchy.rq
// lists a class, in the data model or one of its imports.
function isClass(store: RdfStore, iri: string): boolean {
  const term = factory.namedNode(iri);
  const typed = (type: typeof term) => store.countQuads(term, rdf("type"), type, null) > 0;
  return (
    typed(owl("Class")) ||
    typed(rdfs("Class")) ||
    typed(owl("Restriction")) ||
    store.countQuads(term, rdfs("subClassOf"), null, null) > 0
  );
}

// The renderer's resolveLink for the manager: a link to a class's IRI opens that class's page in
// the Knowledge perspective, in the origin it is declared in, instead of the IRI in a new tab.
export function useClassLink(): NonNullable<ShaclRendererProps["resolveLink"]> {
  const dataModel = useDataModel();
  const navigate = useNavigate();
  // The router's own prefix ("#/" for the hash router), so a modifier click opens the page too.
  const root = useHref("/");

  return useCallback(
    (href: string) => {
      if (!isClass(dataModel.store, href)) return undefined;
      const term = factory.namedNode(href);
      const origin = placementOf(dataModel, term).origin ?? "imported";
      const path = classPath(origin, termToSegment(term, dataModel));
      return {
        href: `${root.replace(/\/$/, "")}${path}`,
        target: undefined,
        rel: undefined,
        title: href,
        onClick: (event) => {
          // A modifier or middle click follows the href, in a new tab or window.
          if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          event.preventDefault();
          navigate(path);
        },
      };
    },
    [dataModel, navigate, root],
  );
}
