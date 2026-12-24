# @shapething/shacl-renderer

[![Unit tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-shacl-renderer-unit.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-shacl-renderer.yml) [![Storybook tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-shacl-renderer-storybook.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-shacl-renderer.yml)

A SHACL toolkit for React. Give it a SHACL shapes graph and an RDF data graph and it renders a
user interface for them:

- **edit** – a form for creating or updating a resource,
- **view** – a read-only presentation of a resource,
- **facet** – faceted search/filtering over the instances in a graph.

Validation runs live as you edit. The package implements the
[SHACL 1.2 Core](https://www.w3.org/TR/shacl12-core/) specification and the proposed SHACL-UI
(`shui:`, `http://www.w3.org/ns/shacl-ui/`) extension: widget selection through declarative
scoring, value-node labels via property roles, language resolution, and federated search.

Part of [ShapeThing](https://shapething.com).

## Install

```sh
npm install @shapething/shacl-renderer react react-dom
```

`react` and `react-dom` (^19) are peer dependencies.

## Usage

```tsx
import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory } from "rdf-data-factory";

const factory = new DataFactory();

export function PersonForm() {
  return (
    <ShaclRenderer
      // Either graph can be a URL, a string of RDF (Turtle, JSON-LD, ...), an RdfStore or quads.
      shapesGraph={new URL("https://example.org/shapes.ttl")}
      dataGraph={new URL("https://example.org/people/alice.ttl")}
      focusNode={factory.namedNode("https://example.org/people/alice")}
      nodeShapes={[factory.namedNode("https://example.org/shapes#PersonShape")]}
      mode="edit" // "edit" | "view" | "facet"
      onSubmit={(result: SubmitResult) => {
        // result.dataGraph is a snapshot of the edited data;
        // result.additions / result.deletions are the quads that changed.
        console.log(result.additions, result.deletions);
      }}
    />
  );
}
```

`ShaclRenderer` accepts any subset of the `Environment` fields. Fields you leave out fall back to
their defaults. When `nodeShapes` is omitted, it is resolved from the shapes that target the
`focusNode`. The package also exports the types you need to configure it, write a custom widget,
or write your own preprocessor: `Environment`, `RawEnvironment`, `SubmitResult`, `Preprocessor`,
`WidgetProps`, `WidgetComponent`, `WidgetMeta`, `Widgets`, `PropertyUIElement`, and the values
`defaultPreprocessors`, `defaultWidgets`, `defaultEnvironment` and `minimalEnvironment`.

### Stylesheet

The components render into the DOM and ship their styles as one stylesheet. Import it
once, wherever your application loads global CSS:

```ts
import "@shapething/shacl-renderer/style.css";
```

### Web component

For pages that don't use React themselves, a `<shacl-renderer>` custom element is also
available. You still need to load the stylesheet and install `react`/`react-dom`, because the
element uses them internally.

```html
<link rel="stylesheet" href="/node_modules/@shapething/shacl-renderer/dist/style.css" />
<script type="module">
  import "@shapething/shacl-renderer/webcomponent";
</script>

<shacl-renderer
  shapes="/shapes.ttl"
  data="/alice.ttl"
  focus-node="https://example.org/people/alice"
  node-shapes="https://example.org/shapes#PersonShape"
  mode="edit"
></shacl-renderer>
```

Attributes cover the string and boolean settings. Anything else (pre-parsed stores, custom
widgets, preprocessors, locale loaders) goes through the element's `environment` JavaScript
property. Submitting dispatches a `shacl-submit` `CustomEvent` whose `detail` is the
`SubmitResult`.

### Tools

The `./tools` entry point holds SHACL-driven code generation and conversion utilities. They live
in a separate entry so the renderer bundle doesn't pull in their dependencies:

```ts
import { generate, jsToRdf, rdfToJs, shaclToType } from "@shapething/shacl-renderer/tools";
```

- `generate`: generates fake data that conforms to a shape (uses `@faker-js/faker`).
- `jsToRdf` / `rdfToJs`: convert between plain JavaScript objects and RDF, guided by a shape.
- `shaclToType`: generates TypeScript type declarations from node shapes.

### Astro content loader

The Node-only `./astro` entry point builds on these tools: an [Astro](https://astro.build) content
loader with one entry per shape target (keyed by its IRI, read with `rdfToJs`), which can also
write a zod schema for the collection (generated from `shaclToType`, needs `ts-to-zod` installed):

```ts
// src/content.config.ts
import { astroLoader } from "@shapething/shacl-renderer/astro";
import { defineCollection } from "astro:content";
import { PersonSchema } from "./person";

const people = defineCollection({
  // Paths are globs relative to the Astro project root.
  loader: astroLoader({
    shapes: "./src/rdf/person-shape.ttl",
    data: "./src/rdf/people/*.ttl",
    languages: ["en"],
    schemaFile: "./src/person.ts",
  }),
  schema: PersonSchema,
});
```

### Building on the renderer

Tools that show RDF next to the renderer can use its building blocks, so they behave the same way.
The Manager (`apps/manager.shapething.com`) is built on these.

**Labels.** `termLabel({ term, shapesGraph, languages })` resolves a node's label with the same
rules a form uses: `shui:labelPreference`, `shui:languagePreference` and the given languages. It
returns `undefined` when nothing is found. `bestByLanguage(values, configuredLanguages(store,
languages))` picks among other literals, such as `sh:message`, in the same way. `prefixedIri(term,
prefixes)` gives the `prefix:local` form of an IRI, using the document's own prefixes first.

**Queries.** `select(query, store, bindings?, options?)` runs a SPARQL SELECT on a store, with the
renderer's own Comunica engine, and returns the rows as plain objects of terms:

```ts
import { select } from "@shapething/shacl-renderer";

const query = `
  PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
  SELECT ?label WHERE { ?node rdfs:label ?label }
`;
const rows = await select(query, store, { node });
```

`bindings` pre-binds variables, blank nodes of the store included. Patterns outside `GRAPH {}` see
all graphs. `options.extensionFunctions` adds SPARQL functions, by their IRI: each gets the terms it is
called with and returns a promise of a term. A query string branded with its row type, such as a `TypedQuery<Row>` from
`@shapething/typed-sparql`, gives typed rows.

**Vocabularies.** `rdf`, `rdfs`, `owl`, `sh`, `shui` and `xsd` build IRIs in their namespaces:
`sh("NodeShape")`, `owl("imports")`.

**Imports you load yourself.** The renderer follows `owl:imports` in its sources and merges what
it finds. An application that has already loaded the imports into the stores it passes can turn
this off with `enableOwlImports={false}`, so nothing is fetched twice.

## Funding

This project is funded through [NGI0 Commons Fund](https://nlnet.nl/commonsfund), a fund
established by [NLnet](https://nlnet.nl) with financial support from the European Commission's
[Next Generation Internet](https://ngi.eu) program. Learn more at the
[NLnet project page](https://nlnet.nl/project/ShapeThing).

[<img src="https://nlnet.nl/logo/banner.png" alt="NLnet foundation logo" width="20%" />](https://nlnet.nl)
[<img src="https://nlnet.nl/image/logos/NGI0_tag.svg" alt="NGI Zero Logo" width="20%" />](https://nlnet.nl/commonsfund)

## License

[GPL-3.0-only](./LICENSE)
