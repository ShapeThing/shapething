import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { queryPrefixes, rdf, sh } from "@/helpers/namespaces.ts";
import { compileFilter, compileTargets, type CompileOptions } from "@/facets/compileFilter.ts";
import type { FacetPatterns } from "@/facets/facetQueries.ts";
import type { FilterShape } from "@/facets/filterShape.ts";

/**
 * The query side shared by every collection-level output (table and calendar mode, and their
 * property-level widgets): which resources are in the collection - the targets of the root
 * shape(s), narrowed by an optional facet filter shape - and one page of them in a given order.
 * Built on the same compiled patterns as facet mode (facets/compileFilter.ts), so a collection
 * runs unchanged against the local dataGraph or a SPARQL endpoint, and never enumerates more than
 * the page it shows. The total for a pager is facets/facetQueries.ts's matchCountQuery over the
 * same patterns.
 */

export type CollectionSort = {
  // toSparql() of the path to sort by, from each resource - "" sorts by the resource itself (a
  // table column with `sh:values [ shnex:var "focusNode" ]`), by its label.
  pathSparql: string;
  // toSparql() of the paths to a value's label (its shui:LabelRole paths, else rdfs:label): an IRI
  // or blank node value sorts by its label, or by its IRI as text without one - a literal sorts as
  // itself, so numbers and dates keep their own order.
  labelPathsSparql?: string[];
  direction: "ascending" | "descending";
};

export type CollectionPage = {
  limit: number;
  offset: number;
  sort?: CollectionSort;
};

/**
 * The FilterShape in `store` (Environment.filterGraph): `shape` when given (Environment.filterShape),
 * else the store's one top-level sh:NodeShape - one no other node refers to, unlike the nested node
 * shapes below it (a facet form's filter shape has those, see facets/filterShape.ts). `undefined`
 * for an empty store, which filters nothing. Throws when the store has no top-level shape, or more
 * than one: which to filter by is then for Environment.filterShape to say.
 */
export function filterShapeFromStore(store: RdfStore, shape?: NamedNode): FilterShape | undefined {
  if (shape) return { store, rootNode: shape };
  if (store.size === 0) return undefined;
  const roots = [
    ...new Set(
      store
        .getQuads(null, rdf("type"), sh("NodeShape"))
        .map((quad) => quad.subject)
        .filter((subject) => store.getQuads(null, null, subject).length === 0),
    ),
  ];
  if (roots.length > 1) {
    throw new Error(
      `filterGraph holds ${roots.length} top-level node shapes (${roots.map((root) => root.value).join(", ")}): set filterShape to the one to filter by`,
    );
  }
  const [root] = roots;
  if (root?.termType !== "NamedNode") {
    throw new Error(
      root
        ? "filterGraph's top-level node shape is a blank node: give it an IRI"
        : "filterGraph holds no top-level sh:NodeShape to filter by",
    );
  }
  return { store, rootNode: root };
}

/** The collection of `rootShapes`' targets, narrowed by `filterShape` when given. */
export function collectionPatterns({
  rootShapes,
  shapesGraph,
  filterShape,
  compileOptions,
}: {
  rootShapes: Quad_Subject[];
  shapesGraph: RdfStore;
  filterShape?: FilterShape;
  compileOptions: CompileOptions;
}): FacetPatterns {
  return {
    targets: compileTargets(rootShapes, shapesGraph, compileOptions),
    filter: filterShape ? compileFilter(filterShape, compileOptions) : "",
  };
}

/**
 * What the cells of one page need to render when the collection lives on an endpoint: every triple
 * of each row, and from each value one hop further its literals (the labels a viewer shows for a
 * linked resource), its rdf:type (which shapes give it a color, see st:ColorRole) and, for a blank
 * node value, all of its triples (e.g. an address). Rows that are
 * blank nodes can't be named in a second query, so only IRIs are described.
 */
export function pageDescriptionQuery(rows: Term[]): string | undefined {
  const iris = rows.filter((row) => row.termType === "NamedNode").map((row) => `<${row.value}>`);
  if (iris.length === 0) return undefined;
  return `${queryPrefixes}
CONSTRUCT { ?this ?p ?o . ?o ?p2 ?o2 . } WHERE {
VALUES ?this { ${iris.join(" ")} }
?this ?p ?o .
OPTIONAL { ?o ?p2 ?o2 . FILTER(isLiteral(?o2) || isBlank(?o) || ?p2 = rdf:type) }
}`;
}

/**
 * The whole collection, as ?this bindings, in no order: list mode sorts it itself, by text that
 * SPARQL can't compare the way a reader expects (see modes/list).
 */
export function collectionResourcesQuery({ targets, filter }: FacetPatterns): string {
  return `${queryPrefixes}
SELECT DISTINCT ?this WHERE {
${targets}
${filter}
}`;
}

/**
 * One page of the collection, as ?this bindings (facetQueries.ts's parseInstances reads them).
 * Always fully ordered - by ?this alone, or by the sort path first - so consecutive pages never
 * overlap or skip a resource. A multi-valued sort path sorts by its smallest value ascending and
 * its largest descending; resources without a value on the path come last either way.
 */
export function collectionPageQuery(
  { targets, filter }: FacetPatterns,
  { limit, offset, sort }: CollectionPage,
): string {
  const slice = `LIMIT ${limit}${offset > 0 ? ` OFFSET ${offset}` : ""}`;

  if (!sort) {
    return `${queryPrefixes}
SELECT DISTINCT ?this WHERE {
${targets}
${filter}
}
ORDER BY ?this
${slice}`;
  }

  const descending = sort.direction === "descending";
  const labelPaths = sort.labelPathsSparql ?? [];
  const label =
    labelPaths.length > 0
      ? `OPTIONAL { ?sortRaw ${labelPaths.map((path) => `(${path})`).join("|")} ?sortLabel . }`
      : "";
  return `${queryPrefixes}
SELECT ?this (${descending ? "MAX" : "MIN"}(?sortValue) AS ?sortKey) WHERE {
${targets}
${filter}
${sort.pathSparql ? `OPTIONAL { ?this ${sort.pathSparql} ?sortRaw . ${label} }` : `BIND(?this AS ?sortRaw) ${label}`}
BIND(IF(isLiteral(?sortRaw), ?sortRaw, LCASE(COALESCE(STR(?sortLabel), STR(?sortRaw)))) AS ?sortValue)
}
GROUP BY ?this
ORDER BY (!BOUND(?sortKey)) ${descending ? "DESC" : "ASC"}(?sortKey) ?this
${slice}`;
}
