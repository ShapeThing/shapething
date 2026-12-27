---
title: RdfSource
---

Every graph prop takes an `RdfSource`: `shapesGraph`, `dataGraph`, `scoresGraph`, `readOnlyGraph`, `additionsGraph`, `deletionsGraph`, `highlightGraph`, `validationReport`, `dataEndpoint` and `filterGraph`. It says where [RDF](https://shapething.com/documentation/glossary#rdf) comes from, and the renderer loads it from there.

```ts
type SparqlEndpointUrl = URL & { readonly [sparqlEndpointBrand]: true };

type RdfSource =
  SparqlEndpointUrl | RdfStore | URL | string | Quad[] | DatasetCore | readonly RdfSource[];
```

A `string` is always RDF text. A `URL` is a file, or a SPARQL endpoint when its path ends in `/sparql`. A list is several sources, merged into one graph.

## The options

| Source                             | What the renderer does                                                                                                                                                                                                     |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A string of RDF                    | Parses it as Turtle, which includes N-Triples. For another format, such as JSON-LD, use a file `URL` or parse it yourself into a store.                                                                                    |
| A URL                              | Fetches and parses the file. The format comes from its extension (`.ttl`, `.jsonld`, ...), or else from the `Content-Type` of the response. A failed fetch is retried a few times, then tried once through `corsProxyUrl`. |
| An RdfStore, Quad[] or DatasetCore | Copies the quads, so the renderer's edits never reach your store. A store made with `makeReactive()` is used as it is instead: see [Graphs](/documentation/shacl-renderer/props/graphs).                                   |
| A list of sources                  | Loads each one and merges them into one graph, such as shapes split over several files.                                                                                                                                    |
| A SPARQL endpoint                  | A `SparqlEndpointUrl`, made with `sparqlEndpoint()`. See below.                                                                                                                                                            |

A graph's `owl:imports` are loaded and merged too, unless `enableOwlImports` is `false`. The `@prefix` declarations of the shapes graph, the data graph and a validation report are kept, so values show prefixed, such as `schema:name`.

```tsx
<ShaclRenderer
  shapesGraph={new URL("/shapes/person.ttl", location.href)}
  dataGraph={`
    @prefix schema: <http://schema.org/> .
    <https://example.org/mira> a schema:Person ; schema:name "Mira" .
  `}
  focusNode={factory.namedNode("https://example.org/mira")}
/>
```

## SPARQL endpoints

A [SPARQL](https://shapething.com/documentation/glossary#sparql) endpoint is a `SparqlEndpointUrl`: a `URL` whose path ends in `/sparql`. Make one with `sparqlEndpoint()`, which throws when the path does not end in `/sparql`:

```ts
import { sparqlEndpoint } from "@shapething/shacl-renderer";

const endpoint = sparqlEndpoint("https://example.org/datasets/bakery/sparql");
```

The type guarantees the path where a `SparqlEndpointUrl` is asked for. As an `RdfSource`, a plain `URL` is accepted too, so at runtime any `URL` whose path ends in `/sparql` is read as an endpoint, and never fetched as a file. An endpoint at another path can't be used. An endpoint is never loaded whole: what the renderer asks it for depends on the prop.

| Given as                                | Endpoint with `?default-graph-uri=` | Endpoint without a graph                                                                                                                                                                             |
| --------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dataGraph`                             | That graph is loaded whole.         | The description of `focusNode` is loaded: its own triples, its [blank nodes](https://shapething.com/documentation/glossary#blank-node), and what the paths of its shapes reach. Needs a `focusNode`. |
| `shapesGraph` and the other graph props | That graph is loaded whole.         | Not possible: that would be the whole dataset. The renderer reports an error.                                                                                                                        |
| `dataEndpoint`                          | Queried, only that graph.           | Queried.                                                                                                                                                                                             |

### A named graph

`default-graph-uri` is the SPARQL Protocol's own parameter for choosing a graph. As one of the graph props, the renderer loads the graph it names with one `CONSTRUCT` query. That suits a graph that is not too large, such as the shapes:

```tsx
const endpoint = "https://example.org/datasets/bakery/sparql";
const graph = (iri: string) =>
  sparqlEndpoint(`${endpoint}?default-graph-uri=${encodeURIComponent(iri)}`);

<ShaclRenderer
  shapesGraph={graph("https://example.org/graphs/shapes")}
  dataGraph={graph("https://example.org/graphs/staff")}
  focusNode={factory.namedNode("https://example.org/mira")}
/>;
```

<small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-rdfsource-sparql-endpoints--named-graphs-as-shapes-and-data">Storybook</a></small>

### One resource as the data graph

Without a graph, an endpoint as `dataGraph` loads only the resource the form is about. It is fetched with [@shapething/resource-fetcher](/documentation/resource-fetcher), which keeps blank nodes whole. The shapes guide what it fetches: `nodeShapes` when you give them, or else the shapes that target the resource by the `rdf:type` the endpoint holds for it.

```tsx
<ShaclRenderer
  shapesGraph={new URL("/shapes/baker.ttl", location.href)}
  dataGraph={sparqlEndpoint("https://example.org/datasets/bakery/sparql")}
  focusNode={factory.namedNode("https://example.org/mira")}
/>
```

The data can be in a named graph or in the default graph. Saving is up to you, as with any other source: `onSubmit` gets the changes, and the renderer does not write them back to the endpoint.

<small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-rdfsource-sparql-endpoints--focus-node-from-an-endpoint">Storybook</a></small>

### dataEndpoint

`dataEndpoint` is the data that facet mode, table, calendar and list mode, and `sh:values` node expressions query instead of the data graph. A SPARQL endpoint there is queried, never loaded: each query is sent to it whole, so the endpoint does the counting and sorting, and a dataset far too large for the browser still works. With `default-graph-uri`, every query only sees that graph.

Any other `RdfSource` as `dataEndpoint` is loaded once and queried in the browser, which is useful for data that fits in the browser, and for trying things out.

```tsx
<ShaclRenderer
  mode="facet"
  shapesGraph={new URL("/shapes/products.ttl", location.href)}
  dataEndpoint={sparqlEndpoint("https://example.org/datasets/shop/sparql")}
/>
```

<small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-rdfsource-sparql-endpoints--data-endpoint-scoped-to-a-graph">Storybook</a></small>

## In the web component

The attributes `shapes`, `data`, `data-endpoint` and the other graph attributes are strings. A string without whitespace is a URL, relative to the page, and anything else is RDF text. A URL whose path ends in `/sparql` is an endpoint, as above.

```html
<shacl-renderer
  shapes="/shapes/baker.ttl"
  data="https://example.org/datasets/bakery/sparql"
  focus-node="https://example.org/mira"
></shacl-renderer>
```
