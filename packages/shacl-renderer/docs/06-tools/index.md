---
title: Tools
---

The `./tools` entry point holds code generation and conversion tools that are guided by your
[shapes](https://shapething.com/documentation/glossary#shape). They live in a separate entry so the renderer
bundle doesn't pull in their dependencies:

```ts
import { generate, jsToRdf, rdfToJs, shaclToType } from "@shapething/shacl-renderer/tools";
```

- [SHACL to TypeScript](/documentation/shacl-renderer/tools/shacl-to-type), `shaclToType`: TypeScript types from node shapes.
- [RDF to JavaScript](/documentation/shacl-renderer/tools/rdf-to-js), `rdfToJs`: reads a resource into a plain JavaScript object of that type.
- [JavaScript to RDF](/documentation/shacl-renderer/tools/js-to-rdf), `jsToRdf`: writes a plain JavaScript object back as RDF.
- [Generate data](/documentation/shacl-renderer/tools/generate), `generate`: fake data that conforms to a shape, for fixtures and tests.
- [Astro content loader](/documentation/shacl-renderer/tools/astro-content-loader), `astroLoader`: an Astro content collection from RDF, built on these tools. It comes from its own Node-only entry point, `@shapething/shacl-renderer/astro`.

Every graph option is an [`RdfSource`](/documentation/shacl-renderer/props/rdf-source), as for the renderer: a URL, RDF text, quads, a store, or a list of
these. It is loaded the same way, with its `owl:imports`, and a store you pass is copied, never
changed. A SPARQL endpoint needs a `default-graph-uri`: the tools load that graph whole. All four
tools are async.

shaclToType, rdfToJs and jsToRdf name properties the same way, so the object `rdfToJs` returns
fits the type `shaclToType` generates, and `jsToRdf` takes that same object back.
