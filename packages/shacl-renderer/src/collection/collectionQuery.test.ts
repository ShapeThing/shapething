import { describe, expect, test } from "vite-plus/test";
import type { Quad_Subject } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { ex, queryPrefixes, rdf, rdfs, sh } from "@/helpers/namespaces.ts";
import { constructStore } from "@/helpers/queryEngine.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { factory } from "@/helpers/factory.ts";
import type { QuerySource } from "@/helpers/queryEngine.ts";
import {
  facetQueryRunner,
  matchCountQuery,
  parseInstances,
  parseMatchCount,
} from "@/facets/facetQueries.ts";
import { createFilterShape, setFilterConstraintForProperty } from "@/facets/filterShape.ts";
import { sparqlEndpointFetch } from "@/facets/testing/sparqlEndpointShim.ts";
import { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { defaultWidgets } from "@/widgets/registry.ts";
import {
  collectionPageQuery,
  collectionPatterns,
  collectionResourcesQuery,
  filterShapeFromStore,
  pageDescriptionQuery,
} from "@/collection/collectionQuery.ts";

const SHAPES = `${queryPrefixes}
ex:ProductShape a sh:NodeShape ; sh:targetClass ex:Product ;
  sh:property ex:priceProperty, ex:categoryProperty .
ex:priceProperty sh:path ex:price .
ex:categoryProperty sh:path ex:category .
`;

// ex:novel has no price; ex:laptop has two.
const DATA = `${queryPrefixes}
ex:laptop a ex:Product ; ex:price 900, 100 ; ex:category ex:Electronics .
ex:phone a ex:Product ; ex:price 500 ; ex:category ex:Electronics .
ex:desk a ex:Product ; ex:price 200 ; ex:category ex:Office .
ex:novel a ex:Product .
ex:alice a ex:Person ; ex:price 1 .
`;

const PRICE = `<${ex("price").value}>`;

const sources = [
  [
    "local",
    (dataGraph: RdfStore) => ({ source: { kind: "local", store: dataGraph } as QuerySource }),
  ],
  [
    "endpoint",
    (dataGraph: RdfStore) => ({
      source: { kind: "endpoint", url: "http://endpoint.test/sparql" } as QuerySource,
      fetch: sparqlEndpointFetch(dataGraph),
    }),
  ],
] as const;

describe.each(sources)("collection queries (%s)", (kind, makeSource) => {
  async function setup() {
    const shapesGraph = await parseRdf(SHAPES, "text/turtle");
    const dataGraph = await parseRdf(DATA, "text/turtle");
    const { source, fetch } = makeSource(dataGraph) as {
      source: QuerySource;
      fetch?: typeof globalThis.fetch;
    };
    const run = facetQueryRunner(source, { fetch });
    const compileOptions = {
      classGraphs: kind === "local" ? [shapesGraph, dataGraph] : [shapesGraph],
    };
    const rootShapes = [ex("ProductShape") as Quad_Subject];
    const page = async (...args: Parameters<typeof collectionPageQuery>) =>
      parseInstances(await run(collectionPageQuery(...args))).map((term) => term.value);
    return { shapesGraph, dataGraph, run, compileOptions, rootShapes, page };
  }

  test("without a sort, pages are ordered by resource and don't overlap", async () => {
    const { shapesGraph, compileOptions, rootShapes, page } = await setup();
    const patterns = collectionPatterns({ rootShapes, shapesGraph, compileOptions });
    const first = await page(patterns, { limit: 2, offset: 0 });
    const second = await page(patterns, { limit: 2, offset: 2 });
    expect([...first, ...second]).toEqual(
      [ex("desk"), ex("laptop"), ex("novel"), ex("phone")].map((term) => term.value),
    );
  });

  test("ascending sort uses the smallest value, resources without one come last", async () => {
    const { shapesGraph, compileOptions, rootShapes, page } = await setup();
    const patterns = collectionPatterns({ rootShapes, shapesGraph, compileOptions });
    expect(
      await page(patterns, {
        limit: 10,
        offset: 0,
        sort: { pathSparql: PRICE, direction: "ascending" },
      }),
    ).toEqual([ex("laptop"), ex("desk"), ex("phone"), ex("novel")].map((term) => term.value));
  });

  test("descending sort uses the largest value, resources without one still come last", async () => {
    const { shapesGraph, compileOptions, rootShapes, page } = await setup();
    const patterns = collectionPatterns({ rootShapes, shapesGraph, compileOptions });
    expect(
      await page(patterns, {
        limit: 10,
        offset: 0,
        sort: { pathSparql: PRICE, direction: "descending" },
      }),
    ).toEqual([ex("laptop"), ex("phone"), ex("desk"), ex("novel")].map((term) => term.value));
  });

  test("sorted pages don't overlap", async () => {
    const { shapesGraph, compileOptions, rootShapes, page } = await setup();
    const patterns = collectionPatterns({ rootShapes, shapesGraph, compileOptions });
    const sort = { pathSparql: PRICE, direction: "ascending" } as const;
    const first = await page(patterns, { limit: 3, offset: 0, sort });
    const second = await page(patterns, { limit: 3, offset: 3, sort });
    expect(second).toEqual([ex("novel").value]);
    expect(first).not.toContain(ex("novel").value);
  });

  test("a facet filter shape narrows the collection and its count", async () => {
    const { shapesGraph, dataGraph, run, compileOptions, rootShapes, page } = await setup();
    const filterShape = createFilterShape();
    const category = new PropertyUIElement({
      widgetRegistry: defaultWidgets,
      shapesGraph,
      dataGraph,
      focusNode: ex("unused"),
      propertyShapes: [ex("categoryProperty")],
    });
    setFilterConstraintForProperty(filterShape, category, sh("in"), [ex("Electronics")]);

    // What an app receives from facet mode is a plain copy of the store - read it back from there.
    const submitted = RdfStore.createDefault();
    for (const quad of filterShape.store.getQuads()) submitted.addQuad(quad);
    const patterns = collectionPatterns({
      rootShapes,
      shapesGraph,
      filterShape: filterShapeFromStore(submitted),
      compileOptions,
    });

    expect(await page(patterns, { limit: 10, offset: 0 })).toEqual(
      [ex("laptop"), ex("phone")].map((term) => term.value),
    );
    expect(parseMatchCount(await run(matchCountQuery(patterns)))).toBe(2);
  });

  test("an sh:in on the filter shape's root keeps only those resources", async () => {
    const { shapesGraph, run, compileOptions, rootShapes } = await setup();
    const filterShape = await parseRdf(
      `${queryPrefixes}
      <urn:filter> a sh:NodeShape ; sh:in ( ex:desk ex:novel ex:alice ) .`,
      "text/turtle",
    );
    const patterns = collectionPatterns({
      rootShapes,
      shapesGraph,
      filterShape: filterShapeFromStore(filterShape),
      compileOptions,
    });
    // ex:alice is not a target: the sh:in narrows the collection, it adds nothing to it.
    const found = parseInstances(await run(collectionResourcesQuery(patterns)));
    expect(found.map((term) => term.value).sort()).toEqual([ex("desk").value, ex("novel").value]);
  });
});

test("filterShapeFromStore finds the one top-level shape, not a nested node shape", () => {
  const filterShape = createFilterShape();
  expect(filterShapeFromStore(filterShape.store)?.rootNode.equals(filterShape.rootNode)).toBe(true);
  expect(filterShapeFromStore(RdfStore.createDefault())).toBeUndefined();
});

test("filterShapeFromStore needs filterShape when the store holds more than one top-level shape", async () => {
  const store = await parseRdf(
    `${queryPrefixes}
    <urn:a> a sh:NodeShape ; sh:in ( ex:desk ) .
    <urn:b> a sh:NodeShape ; sh:in ( ex:novel ) .`,
    "text/turtle",
  );
  expect(() => filterShapeFromStore(store)).toThrow(/set filterShape/);
  const named = factory.namedNode("urn:b");
  expect(filterShapeFromStore(store, named)?.rootNode).toBe(named);
});

test("filterShapeFromStore refuses a graph without a named top-level shape", async () => {
  const blank = await parseRdf(
    `${queryPrefixes} [] a sh:NodeShape ; sh:in ( ex:desk ) .`,
    "text/turtle",
  );
  expect(() => filterShapeFromStore(blank)).toThrow(/blank node/);
  const none = await parseRdf(`${queryPrefixes} ex:desk a ex:Thing .`, "text/turtle");
  expect(() => filterShapeFromStore(none)).toThrow(/no top-level/);
});

test("pageDescriptionQuery fetches a page's triples and the labels one hop further", async () => {
  const dataGraph = await parseRdf(
    `${queryPrefixes}
    ex:laptop a ex:Product ; ex:category ex:Electronics ; ex:address [ ex:city "Utrecht" ] .
    ex:Electronics a ex:Category ; rdfs:label "Electronics"@en ; ex:parent ex:Things .
    ex:phone a ex:Product .`,
    "text/turtle",
  );
  const query = pageDescriptionQuery([ex("laptop")])!;
  for (const source of [
    { source: { kind: "local", store: dataGraph } as QuerySource },
    {
      source: { kind: "endpoint", url: "http://endpoint.test/sparql" } as QuerySource,
      fetch: sparqlEndpointFetch(dataGraph),
    },
  ]) {
    const store = await constructStore(query, source.source, { fetch: source.fetch });
    expect(store.getQuads(ex("laptop"), ex("category"), ex("Electronics"))).toHaveLength(1);
    expect(store.getQuads(ex("Electronics"), rdfs("label"))).toHaveLength(1);
    // Its type too: which shapes give it a color (st:ColorRole).
    expect(store.getQuads(ex("Electronics"), rdf("type"), ex("Category"))).toHaveLength(1);
    // Only literals one hop further, except through a blank node.
    expect(store.getQuads(ex("Electronics"), ex("parent"))).toHaveLength(0);
    expect(store.getQuads(null, ex("city"))).toHaveLength(1);
    expect(store.getQuads(ex("phone"))).toHaveLength(0);
  }
  expect(pageDescriptionQuery([])).toBeUndefined();
});

describe.each(sources)("sorting IRI values (%s)", (_kind, makeSource) => {
  const data = `${queryPrefixes}
    ex:zed rdfs:label "Zed Supplies" .
    ex:acme rdfs:label "acme widgets" .
    ex:p1 a ex:Person ; ex:worksFor ex:zed ; ex:email <mailto:b@example.org> .
    ex:p2 a ex:Person ; ex:worksFor ex:acme ; ex:email <mailto:c@example.org> .
    ex:p3 a ex:Person ; ex:worksFor ex:unlabelled ; ex:email <mailto:a@example.org> .
    ex:p4 a ex:Person .`;
  const shapes = `${queryPrefixes} ex:PersonShape a sh:NodeShape ; sh:targetClass ex:Person .`;

  async function sorted(pathSparql: string, labelPathsSparql?: string[]) {
    const shapesGraph = await parseRdf(shapes, "text/turtle");
    const dataGraph = await parseRdf(data, "text/turtle");
    const { source, fetch } = makeSource(dataGraph) as {
      source: QuerySource;
      fetch?: typeof globalThis.fetch;
    };
    const patterns = collectionPatterns({
      rootShapes: [ex("PersonShape") as Quad_Subject],
      shapesGraph,
      compileOptions: { classGraphs: [shapesGraph] },
    });
    const query = collectionPageQuery(patterns, {
      limit: 10,
      offset: 0,
      sort: { pathSparql, labelPathsSparql, direction: "ascending" },
    });
    return parseInstances(await facetQueryRunner(source, { fetch })(query)).map(
      (term) => term.value,
    );
  }

  test("by label, case-insensitively, an unlabelled one by its IRI", async () => {
    // "acme widgets" < "http://example.org/unlabelled" < "zed supplies"
    expect(await sorted(`<${ex("worksFor").value}>`, [`<${rdfs("label").value}>`])).toEqual(
      [ex("p2"), ex("p3"), ex("p1"), ex("p4")].map((term) => term.value),
    );
  });

  test("IRIs without labels sort by their IRI", async () => {
    expect(await sorted(`<${ex("email").value}>`)).toEqual(
      [ex("p3"), ex("p1"), ex("p2"), ex("p4")].map((term) => term.value),
    );
  });
});

test("an empty sort path sorts the resources themselves by their label", async () => {
  const shapesGraph = await parseRdf(
    `${queryPrefixes} ex:PersonShape a sh:NodeShape ; sh:targetClass ex:Person .`,
    "text/turtle",
  );
  const dataGraph = await parseRdf(
    `${queryPrefixes}
    ex:p1 a ex:Person ; rdfs:label "Zoë" .
    ex:p2 a ex:Person ; rdfs:label "anna" .
    ex:p3 a ex:Person ; rdfs:label "Bram" .`,
    "text/turtle",
  );
  const patterns = collectionPatterns({
    rootShapes: [ex("PersonShape") as Quad_Subject],
    shapesGraph,
    compileOptions: { classGraphs: [shapesGraph] },
  });
  const query = collectionPageQuery(patterns, {
    limit: 10,
    offset: 0,
    sort: {
      pathSparql: "",
      labelPathsSparql: [`<${rdfs("label").value}>`],
      direction: "descending",
    },
  });
  const run = facetQueryRunner({ kind: "local", store: dataGraph });
  expect(parseInstances(await run(query)).map((term) => term.value)).toEqual(
    [ex("p1"), ex("p3"), ex("p2")].map((term) => term.value),
  );
});
