import { owl, rdf, rdfs, sh, type ShaclRendererProps } from "@shapething/shacl-renderer";
import type { NamedNode } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { use, useCallback, type MouseEvent } from "react";
import { useHref, useNavigate } from "react-router";
import { topicOf } from "../about/topics.ts";
import { GraphLinkContext, type GraphLink } from "../app/graphLink.ts";
import { placementOf } from "../app/navigation/navigation.ts";
import { aboutLink, classPath, resourcePath, subjectPath, type Origin } from "../app/paths.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory } from "../data-model/rdf.ts";
import { iriToSegment } from "../data-model/prefixes.ts";
import { termToSegment } from "../data-model/segments.ts";
import { vocabulariesOf } from "../data-model/vocabularies.ts";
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

// A graph and what is known around it: a loaded data model, or a graph of the host's (datasetPages).
type Described = Pick<DataModel, "store" | "dataModelIRI">;

// The class a property's page is under: its rdfs:domain, or else an imported schema:domainIncludes,
// or else a super-property's, as propertyIndex.ts lists a property.
function domainOf({ store, dataModelIRI }: Described, iri: string): NamedNode | undefined {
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

// The class an individual's page is under: the first of its types, as `graph` states them, that has a
// page. Not owl:NamedIndividual or another of OWL's own, which only say what kind of term it is.
function classOf(store: RdfStore, iri: string, graph: DataModel["dataModelIRI"]) {
  for (const { object } of store.getQuads(factory.namedNode(iri), rdf("type"), null, graph)) {
    if (object.termType !== "NamedNode" || object.value.startsWith(owl("").value)) continue;
    if (isClass(store, object.value)) return object;
  }
  return undefined;
}

// The page in the Knowledge perspective an IRI has: a class's own, a property's under its domain's
// Properties tab, or an individual's under its class's Individuals tab, each in the origin the class
// is declared in. Only an ontology has that perspective (VocabularyRoute); elsewhere, see
// ontologyLink.
function knowledgePath(dataModel: DataModel, href: string): string | undefined {
  if (!vocabulariesOf(dataModel).owl) return undefined;
  return knowledgePage(
    dataModel,
    href,
    dataModel.dataModelIRI,
    (cls) => placementOf(dataModel, cls).origin ?? "imported",
    (term) => termToSegment(term, dataModel),
  );
}

function knowledgePage(
  dataModel: Described,
  href: string,
  // The graph that describes the IRI, whose individuals have a page there.
  graph: DataModel["dataModelIRI"],
  originOf: (cls: NamedNode) => Origin,
  segmentOf: (term: NamedNode) => string,
): string | undefined {
  const term = factory.namedNode(href);
  const pathOf = (cls: NamedNode) => classPath(originOf(cls), segmentOf(cls));
  if (isClass(dataModel.store, href)) return pathOf(term);
  const domain = domainOf(dataModel, href);
  if (domain) return `${pathOf(domain)}/properties/${segmentOf(term)}`;
  const cls = classOf(dataModel.store, href, graph);
  return cls && `${pathOf(cls)}/individuals/${segmentOf(term)}`;
}

// A class, property or individual from a graph without the Knowledge perspective, such as a recipe's
// class or course from the recipes: the ontology that declares it, of those the graph imports,
// opened on its page there. The segments are whole IRIs, as in otherGraphLink.
function ontologyLink(dataModel: DataModel, href: string, graphLink: GraphLink) {
  const { store, importedGraphIRIs } = dataModel;
  if (vocabulariesOf(dataModel).owl) return undefined;
  const term = factory.namedNode(href);
  for (const graph of importedGraphIRIs) {
    if (store.countQuads(graph, rdf("type"), owl("Ontology"), graph) === 0) continue;
    if (store.countQuads(term, null, null, graph) === 0) continue;
    const page = knowledgePage(
      dataModel,
      href,
      graph,
      (cls) => (store.countQuads(cls, null, null, graph) > 0 ? "managed" : "imported"),
      ({ value }) => iriToSegment(value, {}),
    );
    const link = page && hostGraphLink(graph.value, graphLink, href, page);
    if (link) return link;
  }
  return importedClassLink(dataModel, term, graphLink);
}

// A class of a vocabulary the host has no graph of, such as an allergen's skos:Concept: its page
// among the imported classes of the first ontology that imports the vocabulary.
function importedClassLink(
  { store, importedGraphIRIs }: DataModel,
  term: NamedNode,
  graphLink: GraphLink,
) {
  if (!isClass(store, term.value)) return undefined;
  const page = classPath("imported", iriToSegment(term.value, {}));
  for (const graph of importedGraphIRIs) {
    if (store.countQuads(graph, rdf("type"), owl("Ontology"), graph) === 0) continue;
    if (!importsOf(store, graph).some((it) => store.countQuads(term, null, null, it) > 0)) continue;
    const link = hostGraphLink(graph.value, graphLink, term.value, page);
    if (link) return link;
  }
  return undefined;
}

// The graphs a graph imports, directly or through another.
function importsOf(store: RdfStore, graph: NamedNode): NamedNode[] {
  const found = new Map([[graph.value, graph]]);
  for (const importing of found.values()) {
    for (const { object } of store.getQuads(null, owl("imports"), null, importing)) {
      if (object.termType === "NamedNode") found.set(object.value, object);
    }
  }
  found.delete(graph.value);
  return [...found.values()];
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

// The pages an IRI has in the host's dataset, by what its graphs say about it (QueryResult.describe),
// each in the graph's own name: in an ontology a class's, property's or individual's, in a shapes
// graph a shape's, in any other the resource's. A graph that gives it a type goes first: one that
// only adds to it, such as a label, says less about what it is.
export function datasetPages(store: RdfStore, iri: string): { graph: string; page: string }[] {
  const term = factory.namedNode(iri);
  const segment = iriToSegment(iri, {});
  const graphs = new Map(
    store.getQuads(term).map(({ graph }) => [graph.value, graph as NamedNode]),
  );
  const typed = (graph: NamedNode) => store.countQuads(term, rdf("type"), null, graph) > 0;
  return [...graphs.values()]
    .sort((a, b) => Number(typed(b)) - Number(typed(a)) || a.value.localeCompare(b.value))
    .map((graph) => {
      const holds = (type: NamedNode) => store.countQuads(null, rdf("type"), type, graph) > 0;
      const page =
        (holds(owl("Ontology"))
          ? knowledgePage(
              { store, dataModelIRI: graph },
              iri,
              graph,
              (cls) => (store.countQuads(cls, null, null, graph) > 0 ? "managed" : "imported"),
              ({ value }) => iriToSegment(value, {}),
            )
          : undefined) ??
        (holds(sh("ShapesGraph")) && store.countQuads(term, rdf("type"), sh("NodeShape"), graph) > 0
          ? subjectPath("managed", "shape", segment)
          : resourcePath(segment));
      return { graph: graph.value, page };
    });
}

// useClassLink for the IRIs a query found, which can be in any graph of the dataset, also one the
// open graph does not import. `store`: what the dataset says about them, once it is known.
export function useDatasetLink(
  store: RdfStore | undefined,
): NonNullable<ShaclRendererProps["resolveLink"]> {
  const resolveLink = useClassLink();
  const hostLink = useHostLink(store);
  return useCallback(
    (href: string) => resolveLink(href) ?? hostLink(href),
    [resolveLink, hostLink],
  );
}

// The same without a graph that is open: each link opens a graph of the host's.
export function useHostLink(
  store: RdfStore | undefined,
): NonNullable<ShaclRendererProps["resolveLink"]> {
  const graphLink = use(GraphLinkContext);
  return useCallback(
    (href: string) => {
      if (!store || !graphLink) return undefined;
      for (const { graph, page } of datasetPages(store, href)) {
        const found = hostGraphLink(graph, graphLink, href, page);
        if (found) return found;
      }
      return undefined;
    },
    [store, graphLink],
  );
}

// The renderer's resolveLink for the manager: a link to a class's, property's or individual's IRI
// opens its page in the Knowledge perspective, here or in the ontology that declares it, instead of
// the IRI in a new tab, a link to a resource of the graph its page here, and a link to another graph
// of the host's, or to a resource described in one, opens that graph (see GraphLink).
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
          ? (hostGraphLink(href, graphLink) ??
              ontologyLink(dataModel, href, graphLink) ??
              otherGraphLink(dataModel, href, graphLink))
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

// useClassLink, and for a class without a page that the manager knows by itself, such as the
// sh:DataGraph a graph is: what explains it (AboutFlyOut), as its chip in the heading opens (TypeChip).
export function useTermLink(): NonNullable<ShaclRendererProps["resolveLink"]> {
  const resolveLink = useClassLink();
  const navigate = useNavigate();
  // Over the page that is open, so the topic's id only has to go after it.
  const about = useHref(aboutLink());

  return useCallback(
    (href: string) => {
      const link = resolveLink(href);
      const topic = link ? undefined : topicOf({ value: href });
      if (!topic) return link;
      return {
        href: `${about}${topic.id}`,
        target: undefined,
        rel: undefined,
        title: href,
        onClick: (event) => {
          if (opensElsewhere(event)) return;
          event.preventDefault();
          navigate(aboutLink(topic.id));
        },
      };
    },
    [resolveLink, navigate, about],
  );
}

// A modifier or middle click follows the href, in a new tab or window.
export const opensElsewhere = (event: MouseEvent) =>
  event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

// `title`: the IRI the link is to, the graph's own by default.
export function hostGraphLink(iri: string, graphLink: GraphLink, title = iri, page?: string) {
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
