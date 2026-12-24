import type { BlankNode, Bindings, Source, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { withCorsProxy } from "@/helpers/corsProxy.ts";
import { factory } from "@/helpers/factory.ts";
import type { ExtensionFunction } from "@/helpers/geosparqlFunctions.ts";
import { guardedFetch } from "@/helpers/requestGuard.ts";

// The one Comunica engine every module in this package runs its SPARQL through - a local RDF/JS
// store, a remote SPARQL endpoint and a federated SERVICE clause are all just different sources/
// query text for the same engine. Lives in helpers/ (not outputs/render/) so structure-level
// modules like facets/ can share it without an import cycle. Dynamically imported and cached so
// nothing pays for Comunica until a query actually runs.
let enginePromise: Promise<import("@comunica/query-sparql").QueryEngine> | undefined;
export function getQueryEngine(): Promise<import("@comunica/query-sparql").QueryEngine> {
  // Comunica's streams (readable-stream) expect Node's `process` and `Buffer` globals - installed
  // first, and only now, rather than by every page that renders a form without ever querying.
  enginePromise ??= Promise.all([
    import("@/polyfills/ensureProcess.ts"),
    import("@/polyfills/ensureBuffer.ts"),
  ])
    .then(() => import("@comunica/query-sparql"))
    .then(({ QueryEngine }) => new QueryEngine());
  return enginePromise;
}

// The GeoSPARQL extension functions (and @turf/turf behind them) are only ever needed together
// with the engine, so they're loaded on demand alongside it rather than with the first render.
let extensionFunctionsPromise:
  | Promise<typeof import("@/helpers/geosparqlFunctions.ts").geosparqlExtensionFunctions>
  | undefined;
export function getGeosparqlExtensionFunctions() {
  extensionFunctionsPromise ??= import("@/helpers/geosparqlFunctions.ts").then(
    (module) => module.geosparqlExtensionFunctions,
  );
  return extensionFunctionsPromise;
}

// Passed as Comunica's `context.fetch` when a corsProxyUrl is configured, so every HTTP request
// Comunica makes for a query (a SPARQL endpoint source, a federated SERVICE endpoint) falls back to
// the proxy on a failed direct attempt - the same "try direct first" fallback resolveRdfSources.ts
// applies to shapesGraph/dataGraph/scoresGraph URLs.
export function fetchWithCorsProxyFallback(corsProxyUrl: string): typeof fetch {
  return async (input, init) => {
    const direct = await guardedFetch(input, init).catch((error: Error) => error);
    if (direct instanceof Response && direct.ok) return direct;

    const url = input instanceof Request ? input.url : input.toString();
    return guardedFetch(withCorsProxy(url, corsProxyUrl), init);
  };
}

/**
 * Where a query's triples come from: the already-loaded local store, or a remote SPARQL endpoint
 * (Environment.dataEndpoint). With a single endpoint source Comunica ships the whole query text to
 * the endpoint in one request (aggregates, EXISTS and all) instead of decomposing it into triple
 * patterns - which is what makes facet queries viable against a huge endpoint at all.
 */
/**
 * `fetchFn` with `signal` attached to every request - Comunica's own HTTP requests for one query
 * (an endpoint source, a SERVICE clause) are then cancelled the moment the query is superseded,
 * e.g. by the next keystroke of a search-as-you-type field.
 */
export function fetchWithSignal(fetchFn: typeof fetch, signal: AbortSignal): typeof fetch {
  return (input, init) =>
    fetchFn(input, {
      ...init,
      signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal,
    });
}

export type QuerySource = { kind: "local"; store: RdfStore } | { kind: "endpoint"; url: string };

/**
 * Environment.dataEndpoint once resolved: a SPARQL endpoint (types/RdfSource.ts's
 * SparqlEndpointUrl), or any other RdfSource loaded into a store of its own (see
 * preprocess/resolveRdfSources.ts). Both are RdfSources again, so a re-preprocess keeps them.
 */
export type DataEndpoint = URL | RdfStore;

/** Where a query goes: a DataEndpoint, or a SPARQL endpoint's URL as a string (a SERVICE one). */
export type QueryEndpoint = DataEndpoint | string;

export function dataEndpointSource(dataEndpoint: DataEndpoint): QuerySource {
  return dataEndpoint instanceof URL
    ? { kind: "endpoint", url: dataEndpoint.href }
    : { kind: "local", store: dataEndpoint };
}

/**
 * Comunica's `sources` and `fetch` for querying `endpoint`: an explicit `sparql` source for a URL,
 * else the store itself. Comunica's SPARQL client appends "?query=..." to the endpoint URL as it
 * is, which breaks one that already has a query string (default-graph-uri, an API key): it is
 * given the bare URL instead, and every request to it gets the URL's own parameters back.
 */
// Every request Comunica makes goes through the request guard (helpers/requestGuard.ts), a SERVICE
// clause in a query over a local store included: `fetchFn` defaults to guardedFetch.
export function comunicaContext(endpoint: QueryEndpoint, fetchFn: typeof fetch = guardedFetch) {
  const withFetch = (sources: unknown[], fetchOverride: typeof fetch) => ({
    sources,
    fetch: fetchOverride,
  });
  // Patterns outside GRAPH {} see the union of a store's graphs, as in select().
  if (endpoint instanceof RdfStore) {
    return { ...withFetch([unionSource(endpoint)], fetchFn), unionDefaultGraph: true };
  }
  const url = new URL(endpoint);
  if (!url.search) return withFetch([{ type: "sparql", value: url.href }], fetchFn);

  const base = `${url.origin}${url.pathname}`;
  const inner = fetchFn;
  return withFetch([{ type: "sparql", value: base }], (input, init) => {
    const request = new URL(input instanceof Request ? input.url : input.toString());
    if (`${request.origin}${request.pathname}` === base) {
      for (const [name, value] of url.searchParams) {
        if (!request.searchParams.has(name)) request.searchParams.append(name, value);
      }
    }
    return inner(input instanceof Request ? new Request(request, input) : request, init);
  });
}

// A store has no value-based identity to put in a query cache key: each gets a number of its own.
const storeKeys = new WeakMap<RdfStore, string>();
let nextStoreKey = 0;

/** Identifies a DataEndpoint (or a QuerySource) in query cache keys; undefined is the dataGraph. */
export function dataEndpointKey(endpoint: QueryEndpoint | QuerySource | undefined): string {
  if (endpoint === undefined) return "local";
  if (typeof endpoint === "string") return endpoint;
  if (endpoint instanceof URL) return endpoint.href;
  if ("kind" in endpoint) {
    return endpoint.kind === "endpoint" ? endpoint.url : dataEndpointKey(endpoint.store);
  }
  let key = storeKeys.get(endpoint);
  if (!key) storeKeys.set(endpoint, (key = `store:${nextStoreKey++}`));
  return key;
}

export type QueryOptions = {
  corsProxyUrl?: string;
  // Test/embedding hook: replaces the global fetch for every HTTP request Comunica makes.
  fetch?: typeof fetch;
};

/**
 * Runs a SELECT `query` against `source`, returning every binding. The GeoSPARQL extension
 * functions (helpers/geosparqlFunctions.ts) are registered for a local source only - an endpoint
 * query is shipped whole and the endpoint evaluates geof: itself.
 *
 * An endpoint is passed as an explicit `sparql` source rather than wrapped in a SERVICE clause:
 * Comunica 5 decomposes a SERVICE block's contents into per-pattern requests (one per VALUES row,
 * each joined client-side), whereas a lone `sparql` source gets the whole query in one request,
 * aggregates and geof: filters included.
 */
export async function selectBindings(
  query: string,
  source: QuerySource,
  options: QueryOptions = {},
): Promise<Bindings[]> {
  const engine = await getQueryEngine();
  const fetchOverride =
    options.fetch ??
    (options.corsProxyUrl ? fetchWithCorsProxyFallback(options.corsProxyUrl) : undefined);
  const stream = await engine.queryBindings(query, {
    ...comunicaContext(source.kind === "local" ? source.store : source.url, fetchOverride),
    ...(source.kind === "local"
      ? { extensionFunctions: await getGeosparqlExtensionFunctions() }
      : {}),
  } as never);
  return stream.toArray();
}

/** Runs a CONSTRUCT query against `source`, its triples in a fresh store. */
export async function constructStore(
  query: string,
  source: QuerySource,
  options: QueryOptions = {},
): Promise<RdfStore> {
  const engine = await getQueryEngine();
  const fetchOverride =
    options.fetch ??
    (options.corsProxyUrl ? fetchWithCorsProxyFallback(options.corsProxyUrl) : undefined);
  const stream = await engine.queryQuads(query, {
    ...comunicaContext(source.kind === "local" ? source.store : source.url, fetchOverride),
  } as never);
  const store = RdfStore.createDefault();
  for (const quad of await stream.toArray()) store.addQuad(quad);
  return store;
}

// The row type of a query string branded with one (e.g. a typed-sparql TypedQuery<Row>), else
// a plain record of terms.
type Brand<Query> = Exclude<keyof Query, keyof string>;
export type QueryRow<Query> = [Brand<Query>] extends [never]
  ? Record<string, Term>
  : Query[Brand<Query>] extends infer Row extends object
    ? Row
    : never;

// A store's index of distinct terms, hidden from Comunica: it answers a SELECT DISTINCT over a lone
// pattern from that index (its distinct terms pushdown) in the default graph only, whatever
// unionDefaultGraph says, so with nothing for triples in named graphs. One wrapper per store.
const withoutDistinctTerms = new WeakMap<Source, Source>();
export function unionSource(store: Source): Source {
  const { features } = store as { features?: { indexDistinctTerms?: boolean } };
  if (!features?.indexDistinctTerms) return store;
  let source = withoutDistinctTerms.get(store);
  if (!source) {
    source = new Proxy(store, {
      get(target, property) {
        if (property === "features") {
          const { features } = target as { features?: object };
          return { ...features, indexDistinctTerms: false };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    withoutDistinctTerms.set(store, source);
  }
  return source;
}

/**
 * Runs a SELECT `query` against a local store and returns its rows as plain objects, variable
 * name to term. The store is any RDF/JS source: an RdfStore, or one that wraps another store, such
 * as a TextStore (@shapething/textstore) or a LocalStore (@shapething/localstore). `bindings`
 * pre-binds variables (blank nodes from `store` included). Patterns outside GRAPH {} see the union
 * of all graphs. Blank nodes in the rows are the store's own. `extensionFunctions` adds SPARQL
 * functions of the caller's, by their IRI; their arguments have the store's own blank nodes too.
 */
export async function select<Query extends string>(
  query: Query,
  store: Source,
  bindings: Record<string, Term> = {},
  { extensionFunctions = {} }: { extensionFunctions?: Record<string, ExtensionFunction> } = {},
): Promise<QueryRow<Query>[]> {
  const engine = await getQueryEngine();
  const { BindingsFactory } = await import("@comunica/utils-bindings-factory");
  const initialBindings = new BindingsFactory(factory).fromRecord(
    Object.fromEntries(Object.entries(bindings).map(([name, term]) => [name, toQueryTerm(term)])),
  );
  const stream = await engine.queryBindings(query, {
    sources: [unionSource(store)],
    // A SERVICE clause in the query is a request too.
    fetch: guardedFetch,
    unionDefaultGraph: true,
    initialBindings,
    extensionFunctions: {
      ...(await getGeosparqlExtensionFunctions()),
      ...Object.fromEntries(
        Object.entries(extensionFunctions).map(([iri, run]) => [
          iri,
          (args: Term[]) => run(args.map(toFunctionArgument)),
        ]),
      ),
    },
  } as never);
  const rows = await stream.toArray();
  return rows.map(
    (row) =>
      Object.fromEntries(
        [...row].map(([variable, term]) => [variable.value, toStoreTerm(term)]),
      ) as QueryRow<Query>,
  );
}

// Comunica scopes the blank nodes of a source: it hands them out labelled "bc_0_<label>", with
// the store's own label on a skolem IRI. A raw store blank node as a binding would match nothing,
// so it is given in that form; result blank nodes are turned back into the store's.
const SKOLEM_PREFIX = /^urn:comunica_skolem:source_\d+:/;

function toQueryTerm(term: Term): Term {
  if (term.termType !== "BlankNode") return term;
  const value = `bc_0_${term.value}`;
  return {
    termType: "BlankNode",
    value,
    skolemized: factory.namedNode(`urn:comunica_skolem:source_0:${term.value}`),
    equals: (other?: Term | null) => other?.termType === "BlankNode" && other.value === value,
  } as BlankNode;
}

// A function gets a blank node with only that label, the skolem IRI gone.
const toFunctionArgument = (term: Term): Term =>
  term.termType === "BlankNode" ? factory.blankNode(term.value.replace(/^bc_\d+_/, "")) : term;

function toStoreTerm(term: Term): Term {
  const skolemized = (term as { skolemized?: Term }).skolemized;
  if (term.termType !== "BlankNode" || skolemized?.termType !== "NamedNode") return term;
  return factory.blankNode(skolemized.value.replace(SKOLEM_PREFIX, ""));
}
