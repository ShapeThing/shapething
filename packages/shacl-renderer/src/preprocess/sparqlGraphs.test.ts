import { afterEach, expect, test, vi } from "vite-plus/test";
import type { RdfStore } from "rdf-stores";
import { defaultEnvironment, type RawEnvironment } from "@/environment.ts";
import { sparqlEndpointFetch } from "@/facets/testing/sparqlEndpointShim.ts";
import { ex, rdf } from "@/helpers/namespaces.ts";
import { selectBindings } from "@/helpers/queryEngine.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { resolveRdfSources } from "@/preprocess/resolveRdfSources.ts";
import { sparqlEndpoint } from "@/types/RdfSource.ts";

// Made-up example data: a bakery's shapes and staff, each in a named graph of one endpoint, and
// a supplier in the default graph.
const ENDPOINT = sparqlEndpoint("https://bakery.test/sparql");
const SHAPES_GRAPH = "http://example.org/graphs/shapes";
const DATA_GRAPH = "http://example.org/graphs/staff";

const dataset = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix ex: <http://example.org/> .
  <${SHAPES_GRAPH}> {
    ex:BakerShape a sh:NodeShape ; sh:targetClass ex:Baker ;
      sh:property [ sh:path ex:name ] , [ sh:path ex:address ] .
  }
  <${DATA_GRAPH}> {
    ex:mira a ex:Baker ; ex:name "Mira" ; ex:knows ex:tobi ;
      ex:address [ ex:city "Ollerby" ] .
    ex:tobi a ex:Baker ; ex:name "Tobi" .
  }
  ex:flourmill a ex:Supplier ; ex:name "Flour Mill" ; ex:address [ ex:city "Wendham" ] .
`;

let endpoint: ReturnType<typeof sparqlEndpointFetch>;

async function serve() {
  endpoint = sparqlEndpointFetch(await parseRdf(dataset, "application/trig"));
  const originalFetch = globalThis.fetch;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : input.toString();
    return url.startsWith(ENDPOINT.href) ? endpoint(input, init) : originalFetch(input, init);
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const graphUrl = (graph: string) =>
  sparqlEndpoint(`${ENDPOINT.href}?default-graph-uri=${encodeURIComponent(graph)}`);

function resolve(environment: Partial<RawEnvironment>) {
  return resolveRdfSources({ ...defaultEnvironment, ...environment } as RawEnvironment);
}

const objects = (store: RdfStore, subject: string, predicate: string) =>
  store.getQuads(ex(subject), ex(predicate)).map((quad) => quad.object.value);

test("an endpoint with a default-graph-uri loads that graph whole, as any graph prop", async () => {
  await serve();
  const environment = await resolve({
    shapesGraph: graphUrl(SHAPES_GRAPH),
    dataGraph: graphUrl(DATA_GRAPH),
  });
  expect(environment.shapesGraph.getQuads(ex("BakerShape")).length).toBeGreaterThan(0);
  expect(objects(environment.dataGraph, "mira", "name")).toEqual(["Mira"]);
  expect(objects(environment.dataGraph, "tobi", "name")).toEqual(["Tobi"]);
  // Blank nodes come out whole: the address still has its city.
  const [address] = environment.dataGraph
    .getQuads(ex("mira"), ex("address"))
    .map((quad) => quad.object);
  expect(
    environment.dataGraph.getQuads(address, ex("city")).map((quad) => quad.object.value),
  ).toEqual(["Ollerby"]);
  // Only that graph: nothing from the default graph or the shapes graph.
  expect(objects(environment.dataGraph, "flourmill", "name")).toEqual([]);
  expect(environment.dataGraph.getQuads(ex("BakerShape")).length).toBe(0);
});

test("a bare endpoint as dataGraph loads the focus node's description, guided by the shapes", async () => {
  await serve();
  const environment = await resolve({
    shapesGraph: graphUrl(SHAPES_GRAPH),
    dataGraph: ENDPOINT,
    focusNode: ex("mira"),
  });
  const { dataGraph } = environment;
  expect(objects(dataGraph, "mira", "name")).toEqual(["Mira"]);
  expect(objects(dataGraph, "mira", "knows")).toEqual(["http://example.org/tobi"]);
  // The blank-node address comes along whole.
  const [address] = dataGraph.getQuads(ex("mira"), ex("address")).map((quad) => quad.object);
  expect(address.termType).toBe("BlankNode");
  expect(dataGraph.getQuads(address, ex("city")).map((quad) => quad.object.value)).toEqual([
    "Ollerby",
  ]);
  // Not the resources it links to, nor the rest of the endpoint.
  expect(objects(dataGraph, "tobi", "name")).toEqual([]);
  expect(objects(dataGraph, "flourmill", "name")).toEqual([]);
  // The node shapes target it by the rdf:type the endpoint holds for it.
  expect(environment.nodeShapes.map((shape) => shape.value)).toEqual([ex("BakerShape").value]);
});

test("a bare endpoint as dataGraph also finds a resource in the default graph", async () => {
  await serve();
  const { dataGraph } = await resolve({
    shapesGraph: graphUrl(SHAPES_GRAPH),
    dataGraph: ENDPOINT,
    focusNode: ex("flourmill"),
  });
  expect(objects(dataGraph, "flourmill", "name")).toEqual(["Flour Mill"]);
  expect(dataGraph.getQuads(ex("flourmill"), rdf("type")).length).toBe(1);
  const [address] = dataGraph.getQuads(ex("flourmill"), ex("address")).map((quad) => quad.object);
  expect(dataGraph.getQuads(address, ex("city")).map((quad) => quad.object.value)).toEqual([
    "Wendham",
  ]);
});

test("a bare endpoint as dataGraph needs a focus node", async () => {
  await serve();
  await expect(
    resolve({ shapesGraph: graphUrl(SHAPES_GRAPH), dataGraph: ENDPOINT }),
  ).rejects.toThrow(/needs a focusNode/);
});

test("a bare endpoint as any other graph prop is refused: it would be the whole dataset", async () => {
  await serve();
  await expect(resolve({ shapesGraph: ENDPOINT })).rejects.toThrow(/default-graph-uri/);
});

test("as dataEndpoint, a default-graph-uri scopes every query to that graph", async () => {
  await serve();
  const environment = await resolve({ dataEndpoint: graphUrl(DATA_GRAPH) });
  expect((environment.dataEndpoint as URL).href).toBe(graphUrl(DATA_GRAPH).href);
  const names = await selectBindings("SELECT ?name WHERE { ?s <http://example.org/name> ?name }", {
    kind: "endpoint",
    url: (environment.dataEndpoint as URL).href,
  });
  expect(names.map((binding) => binding.get("name")!.value).sort()).toEqual(["Mira", "Tobi"]);
});
