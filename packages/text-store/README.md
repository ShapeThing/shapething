# Text Store

[![Tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-text-store.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-text-store.yml)

Wraps any [RDF/JS](https://rdf.js.org/stream-spec/) store, such as an [RdfStore](https://github.com/rubensworks/rdf-stores.js) or a [LocalStore](../local-store), and adds in-memory fuzzy text search with [Flexsearch](https://github.com/nextapps-de/flexsearch).

```ts
import { TextStore } from "@shapething/textstore";
import { RdfStore } from "rdf-stores";
import { DataFactory } from "rdf-data-factory";
const factory = new DataFactory();

const store = new TextStore({ store: RdfStore.createDefault() });
store.addQuad(
  factory.quad(
    factory.namedNode("a"),
    factory.namedNode("https://schema.org/name"),
    factory.literal("John Doe"),
  ),
);
const result = store.match(
  null,
  factory.namedNode("https://textstore.shapething.com/search"),
  factory.literal("Jo"),
);
// The stream contains the quad with John Doe
```

Or in SPARQL, for example with Comunica:

```sparql
SELECT ?s ?label WHERE {
  ?s <https://textstore.shapething.com/search> "Jo" .
  ?s <https://schema.org/name> ?label .
}
```

- Patterns without the search predicate are passed through to the wrapped store.
- The text index is built from all literals of the wrapped store on the first search.
- `addQuad()` and `removeQuad()` are forwarded to the wrapped store when it supports them and keep the index up to date.
- SELECT DISTINCT queries over one pattern are answered by the wrapped store when it can (`features.indexDistinctTerms`), such as a LocalStore listing its graphs from the file names.
- When the wrapped store is changed directly, call `await store.reindex()`.
- Use `indexOptions` to configure Flexsearch, for example a typo tolerant encoder.

# Install

```sh
npm install @shapething/textstore
```
