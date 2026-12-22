import { owl, rdf, rdfs, type ShaclRendererProps } from "@shapething/shacl-renderer";
import type { NamedNode } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { use, useCallback, type MouseEvent } from "react";
import { useHref, useNavigate } from "react-router";
import { GraphLinkContext, type GraphLink } from "../app/graphLink.ts";
import { placementOf } from "../app/navigation/navigation.ts";
import { classPath, resourcePath } from "../app/paths.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory } from "../data-model/rdf.ts";
import { iriToSegment } from "../data-model/prefixes.ts";
import { termToSegment } from "../data-model/segments.ts";
import { domainIncludes } from "../data-model/vocabularyConventions.ts";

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

const domainIncludePredicates = domainIncludes.map((iri) => factory.namedNode(iri));

// The class a property's page is under: its rdfs:domain, or else an imported schema:domainIncludes,
// or else a super-property's, as propertyIndex.ts lists a property.
function domainOf({ store, dataModelIRI }: DataModel, iri: string): NamedNode | undefined {
  const seen = new Set<string>();
  const queue = [iri];
  while (queue.length > 0) {
    const property = queue.shift()!;
    if (seen.has(property)) continue;
    seen.add(property);
    const term = factory.namedNode(property);
    const domains = store.getQuads(term, rdfs("domain"), null, null);
    const included = domainIncludePredicates.flatMap((predicate) =>
      store
        .getQuads(term, predicate, null, null)
        .filter(({ graph }) => !graph.equals(dataModelIRI)),
    );
    for (const { object } of domains.length > 0 ? domains : included) {
      if (object.termType === "NamedNode" && isClass(store, object.value)) return object;
    }
    for (const { object } of store.getQuads(term, rdfs("subPropertyOf"), null, null)) {
      if (object.termType === "NamedNode") queue.push(object.value);
    }
  }
  return undefined;
}

// The page in the Knowledge perspective an IRI has: a class's own, or a property's under its
// domain's Properties tab, each in the origin it is declared in.
function knowledgePath(dataModel: DataModel, href: string): string | undefined {
  const term = factory.namedNode(href);
  const pathOf = (cls: NamedNode) =>
    classPath(placementOf(dataModel, cls).origin ?? "imported", termToSegment(cls, dataModel));
  if (isClass(dataModel.store, href)) return pathOf(term);
  const domain = domainOf(dataModel, href);
  return domain && `${pathOf(domain)}/properties/${termToSegment(term, dataModel)}`;
}

// A resource the open graph describes itself: its page under /data.
function ownResourcePath(dataModel: DataModel, href: string): string | undefined {
  const term = factory.namedNode(href);
  if (dataModel.store.countQuads(term, null, null, dataModel.dataModelIRI) === 0) return undefined;
  return resourcePath(termToSegment(term, dataModel));
}

// A resource another graph of the host's describes, such as a recipe's chef in the chefs graph the
// recipes import: that graph, opened on the resource's page. The segment is the whole IRI, as the
// other graph's prefixes may differ from this one's.
function otherGraphLink(dataModel: DataModel, href: string, graphLink: GraphLink) {
  const term = factory.namedNode(href);
  const page = resourcePath(iriToSegment(href, {}));
  for (const graph of dataModel.importedGraphIRIs) {
    if (dataModel.store.countQuads(term, null, null, graph) === 0) continue;
    const link = hostGraphLink(graph.value, graphLink, href, page);
    if (link) return link;
  }
  return undefined;
}

// The renderer's resolveLink for the manager: a link to a class's or property's IRI opens its page
// in the Knowledge perspective instead of the IRI in a new tab, a link to a resource of the graph
// its page here, and a link to another graph of the host's, or to a resource described in one,
// opens that graph (see GraphLink).
export function useClassLink(): NonNullable<ShaclRendererProps["resolveLink"]> {
  const dataModel = useDataModel();
  const graphLink = use(GraphLinkContext);
  const navigate = useNavigate();
  // The router's own prefix ("#/" for the hash router), so a modifier click opens the page too.
  const root = useHref("/");

  return useCallback(
    (href: string) => {
      const path = knowledgePath(dataModel, href) ?? ownResourcePath(dataModel, href);
      if (!path) {
        return graphLink
          ? (hostGraphLink(href, graphLink) ?? otherGraphLink(dataModel, href, graphLink))
          : undefined;
      }
      return {
        href: `${root.replace(/\/$/, "")}${path}`,
        target: undefined,
        rel: undefined,
        title: href,
        onClick: (event) => {
          if (opensElsewhere(event)) return;
          event.preventDefault();
          navigate(path);
        },
      };
    },
    [dataModel, navigate, root, graphLink],
  );
}

// A modifier or middle click follows the href, in a new tab or window.
const opensElsewhere = (event: MouseEvent) =>
  event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

// `title`: the IRI the link is to, the graph's own by default.
function hostGraphLink(iri: string, graphLink: GraphLink, title = iri, page?: string) {
  const link = graphLink(iri, page);
  if (!link) return undefined;
  return {
    href: link.href,
    target: undefined,
    rel: undefined,
    title,
    onClick: (event: MouseEvent) => {
      if (opensElsewhere(event)) return;
      event.preventDefault();
      link.open();
    },
  };
}
