import type { Quad, Quad_Subject } from "@rdfjs/types";
import { guardedFetch } from "@/helpers/requestGuard.ts";
import { RdfStore } from "rdf-stores";
import { parseRdfText as parseText } from "@/helpers/parseRdfText.ts";
import { KEPT_DATA_GRAPH, markOwned } from "@/preprocess/ownedStores.ts";
import type { DataEndpoint } from "@/helpers/queryEngine.ts";
import { defaultEnvironment, type Environment, type RawEnvironment } from "@/environment.ts";
import { isDeactivated } from "@/helpers/isDeactivated.ts";
import { shapesTargetingNode } from "@/resolution/targets.ts";
import { sparqlEndpointUrl, type RdfSource } from "@/types/RdfSource.ts";
import { fetchResourceDescription, sparqlGraphUrl } from "@/preprocess/sparqlGraphs.ts";
import { owl, rdf, sh } from "@/helpers/namespaces.ts";
import { withCorsProxy } from "@/helpers/corsProxy.ts";
import { isKnownNotFound, rememberNotFound } from "@/helpers/notFoundCache.ts";

// Populates Environment.sourcePrefixes by scanning a source's own raw text for `@prefix alias:
// <iri> .` (Turtle/TriG) and SPARQL-style `PREFIX alias: <iri>` declarations - a parsed RdfStore
// keeps only quads, so the source text itself is the only place this is ever observable at all.
// Deliberately NOT sourced from rdf-parse's own 'prefix' stream event: that event is forwarded
// onto its returned stream only once Comunica's actor-bus mediation resolves (see RdfParser.js's
// `mediatorRdfParseHandle.mediate(...).then(...)`), but the underlying N3 StreamParser it wraps
// already starts flowing (and firing 'prefix') the moment `actor.data.pipe(...)` runs inside that
// same mediation - a genuine race in rdf-parse itself, not something a listener placement on our
// end can fix. It reliably loses in this package's actual Vite/browser bundle (readable-stream's
// browser build schedules differently than Node's native streams), silently dropping every
// prefix - confirmed by instrumenting rdf-parse's own forwarding call directly. Scanning the text
// synchronously, before any streaming parse begins, sidesteps the race entirely. A format with no
// prefix concept (N-Triples, JSON-LD, ...) simply matches nothing, which is fine - `sink` just
// stays unfilled for that source.
const AT_PREFIX_PATTERN = /@prefix\s+([A-Za-z][\w.-]*)?:\s*<([^>\s]*)>\s*\./g;
const SPARQL_PREFIX_PATTERN = /(?:^|\s)PREFIX\s+([A-Za-z][\w.-]*)?:\s*<([^>\s]*)>/gi;

const extractSourcePrefixes = (text: string, sink: Map<string, string> | undefined): void => {
  if (!sink) return;
  for (const match of text.matchAll(AT_PREFIX_PATTERN)) sink.set(match[1] ?? "", match[2]);
  for (const match of text.matchAll(SPARQL_PREFIX_PATTERN)) sink.set(match[1] ?? "", match[2]);
};

const storeFromQuads = (quads: Iterable<Quad>): RdfStore => {
  const store = RdfStore.createDefault();
  for (const quad of quads) store.addQuad(quad);
  return store;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Dereferencing over HTTP is inherently flaky (dev servers cold-starting a route, proxies,
// transient network blips), so a fetch failure - including a 404 - is retried a couple of times
// with a short backoff before being treated as a real, permanent failure.
const RETRY_DELAYS_MS = [100, 300, 800, 1500];

type FetchedText = { text: string; contentType: string | undefined };

const toFetchedText = async (response: Response): Promise<FetchedText> => ({
  text: await response.text(),
  contentType: response.headers.get("content-type") ?? undefined,
});

// A cross-origin host with no permissive CORS headers will never succeed as a direct
// browser-origin request no matter how many times it's retried - the browser blocks it as an
// opaque failure with no readable status at all, so it can't even be told apart from a transient
// network blip. `location` is unavailable outside a browser (SSR, Node test runs), in which case
// origin can't be compared at all - treated as same-origin so the (only sensible there) direct
// path is used.
const isCrossOrigin = (url: URL): boolean => {
  try {
    return url.origin !== location.origin;
  } catch {
    return false;
  }
};

const fetchText = async (url: URL, corsProxyUrl: string | undefined): Promise<FetchedText> => {
  // A URL already known (from a previous page load) to 404 is skipped outright, rather than
  // paying the full retry+proxy-fallback cost again for a resource that's already confirmed gone.
  if (isKnownNotFound(url.href)) {
    throw new Error(`Failed to dereference ${url.href}: previously returned 404, not retrying`);
  }

  // A known-cross-origin URL goes straight through the proxy (once configured), rather than
  // wasting several retries plus their backoff delay on a direct attempt that's doomed to repeat
  // the exact same outcome every time - it also means the browser only ever logs one "blocked by
  // CORS" console entry (from the very first, unproxied real-world attempt at this URL) instead
  // of one per retry. A same-origin URL keeps trying directly first, since that's the cheaper,
  // proxy-independent path and it can plausibly recover from a transient failure.
  const proxyOnly = corsProxyUrl !== undefined && isCrossOrigin(url);
  const fetchUrl = proxyOnly ? withCorsProxy(url.href, corsProxyUrl) : url;

  // A SPARQL endpoint answers a CONSTRUCT in whatever format it defaults to, which may be HTML -
  // asked for RDF instead, Turtle first, so its prefixes are kept (see extractSourcePrefixes).
  const init: RequestInit | undefined = sparqlEndpointUrl(url)
    ? { headers: { accept: "text/turtle, application/n-triples;q=0.9, application/rdf+xml;q=0.5" } }
    : undefined;

  for (let attempt = 0; ; attempt++) {
    const response = await guardedFetch(fetchUrl, init).catch((error: Error) => error);
    if (response instanceof Response && response.ok) return toFetchedText(response);

    if (attempt >= RETRY_DELAYS_MS.length) {
      // Direct retries are exhausted - fall back to the configured CORS proxy once, rather than
      // failing outright, before giving up and reporting the original direct-fetch failure.
      // (Already routed through the proxy from the start above when proxyOnly, so there's no
      // separate fallback attempt left to make here.)
      if (corsProxyUrl && !proxyOnly) {
        const proxied = await guardedFetch(withCorsProxy(url.href, corsProxyUrl), init).catch(
          (error: Error) => error,
        );
        if (proxied instanceof Response) {
          if (proxied.ok) return toFetchedText(proxied);
          // The proxied response is a same-origin, fully readable status - a stronger signal
          // than the direct attempt's opaque CORS failure below (which carries no status at
          // all) - so a definitive 404 here is remembered even when the direct attempt wasn't a
          // real Response to begin with.
          if (proxied.status === 404) rememberNotFound(url.href);
          throw new Error(
            `Failed to dereference ${url.href}: ${proxied.status} ${proxied.statusText}`,
          );
        }
      }

      if (response instanceof Response) {
        // Only a genuine, persistent 404 is remembered - a network error/other status might well
        // be transient, and caching that as permanent would wrongly hide the resource forever.
        if (response.status === 404) rememberNotFound(url.href);
        throw new Error(
          `Failed to dereference ${url.href}: ${response.status} ${response.statusText}`,
        );
      }
      throw response;
    }
    await wait(RETRY_DELAYS_MS[attempt]);
  }
};

// shapesGraph, dataGraph and scoresGraph are frequently dereferenced from the very same URL (e.g.
// test fixtures that combine shapes and instance data in one file). Fetching it once per source
// would fire that many concurrent, independent HTTP requests for one resource, which is wasteful.
// Keyed by hashless href, single-flight per call to resolveRdfSources() rather than cached
// module-wide, so a later preprocessing pass still refetches (in case the underlying resource
// changed) and mutation isolation between the returned stores is preserved - only the network
// round trip and parse are shared, each caller still gets its own RdfStore instance built from a
// fresh copy of the parsed quads.
// A URL fetched once (quadCache hit) for, say, shapesGraph must still contribute its own
// `@prefix` declarations to a second caller resolving the very same URL for dataGraph - even
// though the text is only ever fetched (and scanned for prefixes) once. Passing the very same
// `prefixSink` Map in for both callers (see resolveRdfSources below) sidesteps that entirely:
// whichever caller's fetch actually runs writes into the one shared destination, and that scan
// happens synchronously right after the text arrives, strictly before the cached promise
// resolves - so it's always fully populated by the time any awaiter of it proceeds.
const fetchAndParse = async (
  url: URL,
  corsProxyUrl: string | undefined,
  prefixSink?: Map<string, string>,
): Promise<Quad[]> => {
  const hashlessUrl = new URL(url.href.split("#")[0]);
  const { text, contentType } = await fetchText(hashlessUrl, corsProxyUrl);
  extractSourcePrefixes(text, prefixSink);
  // Content-negotiated ontology namespace IRIs (skos:, dct:, foaf:, ...) have no file
  // extension to detect a format from, so the server's own declared Content-Type is used instead
  // in that case - the corsProxy explicitly requests one via an RDF-shaped Accept header. A URL
  // with a real extension (.ttl, .jsonld, ...) keeps using that, since it's a more reliable signal
  // than whatever a plain static file server happens to default its Content-Type header to.
  //
  // Always refetched (the document may have changed), but a response with the very same text as
  // last time reuses that parse - same quads, same blank nodes - so a shapes graph loaded from a URL
  // comes out identical for the next resource and can share its store (see internGraph.ts).
  return parsedOnce(`${hashlessUrl.href}\u0000${contentType ?? ""}\u0000${url.href}`, text, () =>
    parseText(text, { path: hashlessUrl.href, contentType, baseIRI: url.href }),
  );
};

export const dereferenceUrl = async (
  url: URL,
  quadCache: Map<string, Promise<Quad[]>>,
  corsProxyUrl: string | undefined,
  prefixSink?: Map<string, string>,
): Promise<RdfStore> => {
  const hashlessHref = url.href.split("#")[0];

  let quadsPromise = quadCache.get(hashlessHref);
  if (!quadsPromise) {
    quadsPromise = fetchAndParse(url, corsProxyUrl, prefixSink);
    quadCache.set(hashlessHref, quadsPromise);
  }

  return storeFromQuads(await quadsPromise);
};

// owl:imports targets are, unlike the shapes/data sources themselves, effectively static
// vocabulary (sh:, skos:, a project's shared ontology...), yet every preprocessing pass - i.e.
// every environment change, which in an editing app is every re-render that touches the
// shapesGraph - would otherwise refetch and reparse them all. So they alone are cached for the
// lifetime of the page, keyed by hashless href. The prefixes a document declares are cached
// alongside its quads and replayed into each caller's prefixSink, since a cache hit never
// rescans the text. A failed dereference is evicted so a later pass can retry it (a confirmed
// 404 is already remembered separately, by notFoundCache).
type CachedImport = { quads: Quad[]; prefixes: Map<string, string> };
const owlImportsCache = new Map<string, Promise<CachedImport>>();

export const clearOwlImportsCache = (): void => owlImportsCache.clear();

const dereferenceImport = async (
  url: URL,
  quadCache: Map<string, Promise<Quad[]>>,
  corsProxyUrl: string | undefined,
  prefixSink?: Map<string, string>,
): Promise<RdfStore> => {
  const hashlessHref = url.href.split("#")[0];
  // An import of a document this very pass already dereferences as a top-level source (e.g. an
  // import cycle back to the dataGraph URL) reuses that fetch instead of a second one.
  const current = quadCache.get(hashlessHref);
  if (current) return storeFromQuads(await current);

  let cached = owlImportsCache.get(hashlessHref);
  if (!cached) {
    const prefixes = new Map<string, string>();
    cached = fetchAndParse(url, corsProxyUrl, prefixes).then((quads) => ({ quads, prefixes }));
    owlImportsCache.set(hashlessHref, cached);
    cached.catch(() => {
      if (owlImportsCache.get(hashlessHref) === cached) owlImportsCache.delete(hashlessHref);
    });
  }

  const { quads, prefixes } = await cached;
  for (const [alias, iri] of prefixes) prefixSink?.set(alias, iri);
  return storeFromQuads(quads);
};

// The quads of the last text fetched from each URL (key: URL plus everything else the parse
// depends on), reused while the URL keeps serving that same text. A few URLs only.
const fetchedTexts = new Map<string, { text: string; quads: Promise<Quad[]> }>();
const FETCHED_TEXTS_KEPT = 16;

const parsedOnce = (key: string, text: string, parse: () => Promise<Quad[]>): Promise<Quad[]> => {
  const cached = fetchedTexts.get(key);
  fetchedTexts.delete(key);
  const quads = cached?.text === text ? cached.quads : parse();
  quads.catch(() => fetchedTexts.get(key)?.quads === quads && fetchedTexts.delete(key));
  fetchedTexts.set(key, { text, quads });
  const oldest = fetchedTexts.keys().next();
  if (fetchedTexts.size > FETCHED_TEXTS_KEPT && !oldest.done) fetchedTexts.delete(oldest.value);
  return quads;
};

// The quads of a Turtle text, kept for the few texts parsed last: parsing the same text again
// would not only redo the work but also mint new blank nodes, so the same shapes would no longer
// come out of preprocessing as the very same quads (see outputs/render/rendererSession.ts).
const parsedTexts = new Map<string, Promise<Quad[]>>();
const PARSED_TEXTS_KEPT = 8;

const parseRdfText = async (text: string, prefixSink?: Map<string, string>): Promise<RdfStore> => {
  extractSourcePrefixes(text, prefixSink);
  let quads = parsedTexts.get(text);
  if (quads) {
    // Most recently used last.
    parsedTexts.delete(text);
  } else {
    quads = parseText(text, { contentType: "text/turtle" });
    quads.catch(() => parsedTexts.get(text) === quads && parsedTexts.delete(text));
    const oldest = parsedTexts.keys().next();
    if (parsedTexts.size >= PARSED_TEXTS_KEPT && !oldest.done) parsedTexts.delete(oldest.value);
  }
  parsedTexts.set(text, quads);
  // A store of its own: the caller adds to it (imports, missing shapes).
  return storeFromQuads(await quads);
};

// owl:imports is resolved transitively: importing graph B into A can itself declare further
// imports, so the store is rescanned after every merge until a pass turns up nothing new.
// visitedImports is scoped to a single resolveRdfSource() call (one store) so that an import
// cycle (A imports B, B imports A) terminates instead of looping forever. It must NOT be shared
// across shapesGraph/dataGraph/scoresGraph: each of those needs the same import actually merged
// into its own store, and owlImportsCache (page-wide) already dedups the fetch itself -
// sharing visitedImports too would make whichever store claims an href first "consume" it, leaving
// the others without the merge.
//
// `importedSink`, when given, receives every quad an import actually added (one the store didn't
// already assert itself), so a caller can tell asserted triples from merged-in vocabulary.
const resolveOwlImports = async (
  store: RdfStore,
  quadCache: Map<string, Promise<Quad[]>>,
  visitedImports: Set<string>,
  corsProxyUrl: string | undefined,
  prefixSink?: Map<string, string>,
  importedSink?: RdfStore,
): Promise<void> => {
  const importUrls = new Set<string>();
  for (const quad of store.getQuads(null, owl("imports"), null, null)) {
    if (quad.object.termType === "NamedNode" && !visitedImports.has(quad.object.value)) {
      importUrls.add(quad.object.value);
    }
  }
  if (!importUrls.size) return;

  for (const href of importUrls) visitedImports.add(href);

  // owl:imports targets are frequently third-party ontology URLs outside this app's control, and
  // dead/unreachable ones are common in practice (moved docs, expired domains, etc). A single dead
  // import must not fail the whole environment - it's supplementary vocabulary, not the actual
  // shapes/data being rendered - so each import is resolved independently and a failure is only
  // logged, not thrown.
  const hrefs = [...importUrls];
  const importedStores = await Promise.allSettled(
    hrefs.map((href) => dereferenceImport(new URL(href), quadCache, corsProxyUrl, prefixSink)),
  );
  for (const [index, result] of importedStores.entries()) {
    if (result.status === "rejected") {
      console.warn(
        `[shacl-renderer] Failed to resolve owl:imports <${hrefs[index]}>:`,
        result.reason,
      );
      continue;
    }
    for (const quad of result.value.getQuads()) {
      if (store.addQuad(quad)) importedSink?.addQuad(quad);
    }
  }

  await resolveOwlImports(store, quadCache, visitedImports, corsProxyUrl, prefixSink, importedSink);
};

// Bootstraps shapesGraph from the DATA graph's own sh:shape declarations (3.1.3.7 Explicit shape
// targets, see resolution/targets.ts) when the caller supplied no shapes graph at all. This lets a
// standalone resource - fetched with nothing but its data - name where its own shape lives (`<node>
// sh:shape <shapeIri>`) instead of requiring the embedder to already know and pass it in. Every
// distinct sh:shape object IRI is dereferenced the same way an owl:imports target is (same
// quadCache as the top-level sources, so a shape document also given as shapesGraph/dataGraph
// isn't fetched twice), merged into
// a fresh store, and resolveOwlImports is run on that afterwards so an owl:imports the fetched shape
// document itself declares is still picked up.
//
// Only fires when shapesGraph.size === 0: a shapesGraph the caller did supply - even a small,
// deliberately partial one - is left exactly as given, since sh:shape is meant to bootstrap the "no
// shapes at all" case, not overlay onto an intentionally scoped one. Returns a brand new RdfStore
// rather than mutating the given (empty) one in place: unlike a URL-sourced store, an
// already-materialized RdfStore passed in as `raw.shapesGraph` is returned as the very same instance
// by resolveRdfSource, and it's frequently a caller-held constant (e.g. defaultEnvironment's own
// module-level RdfStore.createDefault()) reused - unmutated - across many independent
// resolveRdfSources() calls; mutating it here would leak dereferenced shapes from one call's data
// graph into every other call that also defaults shapesGraph.
const dereferenceShapeTargets = async (
  dataGraph: RdfStore,
  quadCache: Map<string, Promise<Quad[]>>,
  corsProxyUrl: string | undefined,
  prefixSink?: Map<string, string>,
  followOwlImports = true,
): Promise<RdfStore | undefined> => {
  const shapeIris = new Set<string>();
  for (const quad of dataGraph.getQuads(null, sh("shape"))) {
    if (quad.object.termType === "NamedNode") shapeIris.add(quad.object.value);
  }
  if (!shapeIris.size) return undefined;

  const hrefs = [...shapeIris];
  const dereferenced = await Promise.allSettled(
    hrefs.map((href) => dereferenceUrl(new URL(href), quadCache, corsProxyUrl, prefixSink)),
  );

  const merged = RdfStore.createDefault();
  for (const [index, result] of dereferenced.entries()) {
    if (result.status === "rejected") {
      console.warn(
        `[shacl-renderer] Failed to dereference sh:shape <${hrefs[index]}>:`,
        result.reason,
      );
      continue;
    }
    for (const quad of result.value.getQuads()) merged.addQuad(quad);
  }
  if (merged.size === 0) return undefined;

  if (followOwlImports) {
    await resolveOwlImports(merged, quadCache, new Set<string>(), corsProxyUrl, prefixSink);
  }
  return merged;
};

// A literal Quad[] and a list of RdfSources to merge are both plain arrays, so they're
// disambiguated by shape: an empty array is treated as (empty) quads, and a non-empty one is
// treated as quads only if its first element actually looks like a Quad.
const isQuad = (value: unknown): value is Quad =>
  value !== null &&
  typeof value === "object" &&
  "subject" in value &&
  "predicate" in value &&
  "object" in value &&
  "graph" in value;

const isRdfSourceList = (source: RdfSource): source is readonly RdfSource[] =>
  Array.isArray(source) && source.length > 0 && !isQuad(source[0]);

// An already-materialized RdfStore source is copied, never used as-is: the result gets owl:imports
// merged into it, preprocessing may add to it (missing shapes, dereferenced labels), and a
// dataGraph is then edited in place by widgets - none of which may leak into a store the caller
// still holds (and may be sharing with other renderers).
const copyStore = (source: RdfStore): RdfStore => {
  const copy = RdfStore.createDefault();
  for (const quad of source.getQuads()) copy.addQuad(quad);
  return copy;
};

export const resolveRdfSource = async (
  source: RdfSource,
  quadCache: Map<string, Promise<Quad[]>>,
  corsProxyUrl: string | undefined,
  prefixSink?: Map<string, string>,
  importedSink?: RdfStore,
  followOwlImports = true,
): Promise<RdfStore> => {
  if (isRdfSourceList(source)) {
    const sinks = source.map(() => RdfStore.createDefault());
    const stores = await Promise.all(
      source.map((nestedSource, index) =>
        resolveRdfSource(
          nestedSource,
          quadCache,
          corsProxyUrl,
          prefixSink,
          sinks[index],
          followOwlImports,
        ),
      ),
    );
    const merged = RdfStore.createDefault();
    for (const store of stores) {
      for (const quad of store.getQuads()) merged.addQuad(quad);
    }
    // A quad counts as imported only when no source in the list asserts it itself.
    if (importedSink) {
      const has = (store: RdfStore, quad: Quad) =>
        store.getQuads(quad.subject, quad.predicate, quad.object, quad.graph).length > 0;
      const assertedElsewhere = (quad: Quad) =>
        stores.some((store, index) => has(store, quad) && !has(sinks[index], quad));
      for (const sink of sinks) {
        for (const quad of sink.getQuads()) {
          if (!assertedElsewhere(quad)) importedSink.addQuad(quad);
        }
      }
    }
    return merged;
  }

  // A SPARQL endpoint loads the graph its default-graph-uri names; without one it would be the
  // whole dataset (a bare endpoint as dataGraph is resolveRdfSources' own case, see
  // fetchResourceDescription).
  const endpoint = sparqlEndpointUrl(source);
  if (endpoint) {
    const graphUrl = sparqlGraphUrl(endpoint);
    if (!graphUrl) {
      throw new Error(
        `${endpoint} is a SPARQL endpoint without a graph: add ?default-graph-uri=<graph> to load that graph`,
      );
    }
    source = graphUrl;
  }

  const store =
    source instanceof RdfStore
      ? copyStore(source)
      : source instanceof URL
        ? await dereferenceUrl(source, quadCache, corsProxyUrl, prefixSink)
        : Array.isArray(source)
          ? storeFromQuads(source)
          : typeof source === "string"
            ? await parseRdfText(source, prefixSink)
            : storeFromQuads(source);

  if (followOwlImports) {
    await resolveOwlImports(
      store,
      quadCache,
      new Set<string>(),
      corsProxyUrl,
      prefixSink,
      importedSink,
    );
  }
  return store;
};

const keptDataGraph = (raw: RawEnvironment): Promise<RdfStore> | undefined => {
  const kept = (raw as { [KEPT_DATA_GRAPH]?: RdfStore })[KEPT_DATA_GRAPH];
  return kept !== undefined && kept === raw.dataGraph ? Promise.resolve(kept) : undefined;
};

// The endpoint of a dataGraph given as a bare SPARQL endpoint - one without a default-graph-uri,
// which is loaded whole like any other graph instead.
const resourceEndpoint = (source: RdfSource): string | undefined => {
  const endpoint = sparqlEndpointUrl(source);
  return endpoint && !sparqlGraphUrl(endpoint) ? endpoint : undefined;
};

// A SPARQL endpoint stays its URL; any other source is loaded into a store, which is only ever
// read, so a store passed in (a re-preprocess hands back the one resolved before) is used as is.
const resolveDataEndpoint = async (
  source: RdfSource | undefined,
  resolve: (source: RdfSource) => Promise<RdfStore>,
): Promise<DataEndpoint | undefined> => {
  if (source === undefined) return undefined;
  if (source instanceof RdfStore) return source;
  return sparqlEndpointUrl(source) ? (source as URL) : resolve(source);
};

export const resolveRdfSources = async (raw: RawEnvironment): Promise<Environment> => {
  const quadCache = new Map<string, Promise<Quad[]>>();
  // Shared by both graphs (rather than one Map each) so a source URL dereferenced once for, say,
  // shapesGraph but then cache-hit by dataGraph's own resolveRdfSource call still contributes its
  // `@prefix` declarations to the result - see dereferenceUrl's doc comment.
  const sourcePrefixes = new Map<string, string>();
  const { corsProxyUrl } = raw;
  // "shapesGraph" follows the shapes graph's owl:imports (also of shapes found through the data's
  // sh:shape) and leaves every other source's as they are.
  const followShapesImports = raw.enableOwlImports !== false;
  const followOwlImports = followShapesImports && raw.enableOwlImports !== "shapesGraph";
  const importedDataGraph = RdfStore.createDefault();
  const resolve = (
    source: RdfSource,
    prefixSink?: Map<string, string>,
    importedSink?: RdfStore,
    follow = followOwlImports,
  ): Promise<RdfStore> =>
    resolveRdfSource(source, quadCache, corsProxyUrl, prefixSink, importedSink, follow);
  const optional = (source: RdfSource | undefined) =>
    source !== undefined ? resolve(source) : undefined;
  // A bare SPARQL endpoint as dataGraph: the focus node's description is fetched from it, guided by
  // the shapes graph - so once that is resolved, below.
  const kept = keptDataGraph(raw);
  const dataGraphEndpoint = kept ? undefined : resourceEndpoint(raw.dataGraph);
  const [
    resolvedShapesGraph,
    resolvedDataGraph,
    scoresGraph,
    readOnlyGraph,
    additionsGraph,
    deletionsGraph,
    validationReport,
    dataEndpoint,
  ] = await Promise.all([
    resolve(raw.shapesGraph, sourcePrefixes, undefined, followShapesImports),
    // The live dataGraph of a re-preprocess is taken as it is - see ownedStores.ts's KEPT_DATA_GRAPH.
    kept ??
      (dataGraphEndpoint ? undefined : resolve(raw.dataGraph, sourcePrefixes, importedDataGraph)),
    resolve(raw.scoresGraph),
    optional(raw.readOnlyGraph),
    optional(raw.additionsGraph),
    optional(raw.deletionsGraph),
    // Its own prefixes count too: a report's sh:resultPath is rendered prefixed.
    raw.validationReport !== undefined ? resolve(raw.validationReport, sourcePrefixes) : undefined,
    resolveDataEndpoint(raw.dataEndpoint, resolve),
  ]);

  const hasFocusNode =
    raw.mode !== "facet" && raw.focusNode && !raw.focusNode.equals(defaultEnvironment.focusNode);
  let dataGraph = resolvedDataGraph;
  if (dataGraphEndpoint) {
    const focusNode = raw.focusNode;
    if (!hasFocusNode || focusNode.termType !== "NamedNode") {
      throw new Error(
        `dataGraph ${dataGraphEndpoint} is a SPARQL endpoint: it loads the focus node's description, so it needs a focusNode IRI. To query an endpoint in facet, table, calendar or list mode, use dataEndpoint.`,
      );
    }
    const description = await fetchResourceDescription({
      endpoint: dataGraphEndpoint,
      focusNode,
      shapesGraph: resolvedShapesGraph,
      nodeShapes: raw.nodeShapes ?? [],
      targetingShapes: (typesGraph) =>
        shapesTargetingNode(focusNode, resolvedShapesGraph, typesGraph).filter(
          (shape) => !isDeactivated(shape, resolvedShapesGraph),
        ),
      corsProxyUrl,
    });
    // As any other store: its owl:imports followed, the copy the renderer's own.
    dataGraph = await resolve(description, sourcePrefixes, importedDataGraph);
  }
  if (!dataGraph) throw new Error("dataGraph could not be resolved");

  // A report renders fine without shapes (see preprocess/validationReport.ts), so report mode never
  // goes looking for them through the data's own rdf:type/sh:shapesGraph. Nor does triples mode.
  const shapesGraph =
    resolvedShapesGraph.size === 0 && raw.mode !== "report" && raw.mode !== "triples"
      ? ((await dereferenceShapeTargets(
          dataGraph,
          quadCache,
          corsProxyUrl,
          sourcePrefixes,
          followShapesImports,
        )) ?? resolvedShapesGraph)
      : resolvedShapesGraph;

  // With no nodeShapes given but a real focusNode (not defaultEnvironment's placeholder), render
  // whatever shapes actually target that node (3.1.3, via rdf:type + rdfs:subClassOf etc). Without
  // a focusNode, or when nothing targets it yet (e.g. an untyped new resource), every sh:NodeShape
  // in the shapes graph is used instead. A sh:deactivated shape is never one of them.
  let nodeShapes: Quad_Subject[] = [];
  const isActive = (shape: Quad_Subject) => !isDeactivated(shape, shapesGraph);
  if (!raw.nodeShapes?.length) {
    if (hasFocusNode) {
      nodeShapes = shapesTargetingNode(raw.focusNode, shapesGraph, dataGraph).filter(isActive);
    }
    if (nodeShapes.length === 0) {
      nodeShapes = shapesGraph
        .getQuads(null, rdf("type"), sh("NodeShape"), null)
        .map((quad) => quad.subject)
        .filter(isActive);
    }
  }

  return {
    ...raw,
    // Built by this pass from the caller's source(s), never the caller's own store - see ownedStores.ts.
    shapesGraph: markOwned(shapesGraph),
    dataGraph,
    scoresGraph,
    readOnlyGraph,
    additionsGraph,
    deletionsGraph,
    validationReport,
    dataEndpoint,
    // Live props: EnvironmentContextProvider resolves them (and replaces these) - see useLiveGraph.
    highlightGraph: raw.highlightGraph instanceof RdfStore ? raw.highlightGraph : undefined,
    filterGraph: raw.filterGraph instanceof RdfStore ? raw.filterGraph : undefined,
    importedDataGraph,
    nodeShapes: raw.nodeShapes?.length ? raw.nodeShapes : nodeShapes,
    // The embedder's own prefixes (such as an app that parsed its sources itself) win over the
    // ones found while parsing.
    sourcePrefixes: { ...Object.fromEntries(sourcePrefixes), ...raw.sourcePrefixes },
  };
};
