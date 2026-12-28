# Monorepo of ShapeThing

[![Lint](https://github.com/ShapeThing/shapething/actions/workflows/lint.yml/badge.svg?branch=main)](https://github.com/ShapeThing/shapething/actions/workflows/lint.yml)

ShapeThing is a collection of tools to make developing applications based on RDF easier. These tools are all using TypeScript and use the RDF/js ecosystem.

## Packages

In order of size / functionality.

### SHACL renderer

[![Unit tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-shacl-renderer-unit.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-shacl-renderer.yml) [![Storybook tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-shacl-renderer-storybook.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-shacl-renderer.yml)

A toolkit to render SHACL. It can render forms, displays and facets. There are also tools to generate TypeScript types, generate RDF data and transfrom from RDF to JavaScript and vice versa.

### Resource fetcher

[![Tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-resource-fetcher.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-resource-fetcher.yml)

Fetches resources via CBD (concise bounded description) and SHACL shapes from SPARQL endpoints or in-memory stores.

### Typed SPARQL

[![Tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-typed-sparql.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-typed-sparql.yml)

A Vite plugin to have strong types for SPARQL select queries.

### SPARQL editor

[![Tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-sparql-editor.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-sparql-editor.yml)

A React editor for SPARQL 1.2 that completes the graphs, subjects, predicates and values of your data.

### Local store

[![Tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-local-store.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-local-store.yml)

A Chrome only RDF/js store that allows SPARQL on a folder on disk. Files are relative to the base IRI or they contain the named graph as a hash.

### Text store

[![Tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-text-store.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-text-store.yml)

A wrapper for an RDF/js store that enables TRIE searches on the literals in the store.

## Apps

- [shapething.com](https://shapething.com): the website, with the documentation and the ShapeThing ontology.
- [Manager](https://manager.shapething.com/?dataset=example): edit ontologies, SHACL shapes and data in the browser. Open a folder of Turtle files, connect a SPARQL endpoint, or look around in the example. [![Unit tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-manager-unit.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-manager.yml) [![Storybook tests](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/ShapeThing/shapething/badges/test-manager-storybook.json)](https://github.com/ShapeThing/shapething/actions/workflows/test-manager.yml)
- [Address Book](https://addressbook.shapething.com): an address book in a folder on your computer, shaped by a SHACL shape you can change.
- [Influence](https://influence.shapething.com): explore who influenced whom, with data from Wikidata.
- [SHACL renderer](https://shacl-renderer.shapething.com): the website of the SHACL renderer, with guides and references.
- [SHACL renderer playground](https://play.shacl-renderer.shapething.com): try the SHACL renderer with your own shapes and data.
- [SHACL renderer embed](https://embed.shacl-renderer.shapething.com): put a SHACL form on any page with one script tag.
- [Resource fetcher](https://resource-fetcher.shapething.com): examples that show how the resource fetcher works, step by step.
- [ShapeThing app](https://app.shapething.com): browse, create and import RDF data. Its source is in a private repository.
- [CORS proxy](apps/cors.shapething.com): the proxy the other apps use to fetch RDF from servers without CORS headers. It has no page of its own, so this links to the source.
