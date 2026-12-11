---
title: SHACL renderer
order: 1
example: viewing-and-editing
---

A SHACL toolkit for React. Give it [shapes](https://shapething.com/documentation/glossary#shape) and [RDF](https://shapething.com/documentation/glossary#rdf) data and it renders a user interface for them, in one of its [modes](/documentation/shacl-renderer/modes):

- [**edit**](/documentation/shacl-renderer/modes/edit) – a form for creating or updating a [resource](https://shapething.com/documentation/glossary#resource), the default,
- [**view**](/documentation/shacl-renderer/modes/view) – a resource, read-only, or what changed in it,
- [**report**](/documentation/shacl-renderer/modes/report) – a SHACL validation report, under the properties it is about,
- [**facet**](/documentation/shacl-renderer/modes/facet) – filters, which make a filter shape for a table, calendar or list,
- [**table**](/documentation/shacl-renderer/modes/table) – every targeted resource as a row,
- [**calendar**](/documentation/shacl-renderer/modes/calendar) – every targeted resource as an event, by its dates,
- [**list**](/documentation/shacl-renderer/modes/list) – every targeted resource as an item.

Its [tools](/documentation/shacl-renderer/tools) work from the same shapes, without rendering anything:

- [SHACL to TypeScript](/documentation/shacl-renderer/tools/shacl-to-type), `shaclToType` – TypeScript types from node shapes,
- [RDF to JavaScript](/documentation/shacl-renderer/tools/rdf-to-js), `rdfToJs` – reads a resource into a plain JavaScript object of that type,
- [JavaScript to RDF](/documentation/shacl-renderer/tools/js-to-rdf), `jsToRdf` – writes such an object back as RDF,
- [Generate data](/documentation/shacl-renderer/tools/generate), `generate` – fake data that conforms to a shape, for fixtures and tests,
- [Astro content loader](/documentation/shacl-renderer/tools/astro-content-loader), `astroLoader` – an Astro content collection from RDF.

Validation runs live as you edit. The package implements
[SHACL 1.2 Core](https://www.w3.org/TR/shacl12-core/) [SHACL-UI](https://www.w3.org/TR/shacl12-ui/) widget selection through declarative
scoring, value-node labels via property roles, language resolution, and federated search.
