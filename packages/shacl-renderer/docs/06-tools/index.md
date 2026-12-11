---
title: Tools
---

The `./tools` entry point holds code generation and conversion tools that are guided by your
[shapes](https://shapething.com/glossary#shape). They live in a separate entry so the renderer
bundle doesn't pull in their dependencies:

```ts
import {
  buildOntology,
  generate,
  jsToRdf,
  rdfToJs,
  shaclToType,
} from "@shapething/shacl-renderer/tools";
```

- [shaclToType](/documentation/shacl-renderer/tools/shacl-to-type): TypeScript types from node shapes.
- [rdfToJs](/documentation/shacl-renderer/tools/rdf-to-js): reads a resource into a plain JavaScript object of that type.
- [jsToRdf](/documentation/shacl-renderer/tools/js-to-rdf): writes a plain JavaScript object back as RDF.
- [generate](/documentation/shacl-renderer/tools/generate): fake data that conforms to a shape, for fixtures and tests.
- [buildOntology](/documentation/shacl-renderer/tools/build-ontology): the ShapeThing ontology as Turtle.

shaclToType, rdfToJs and jsToRdf name properties the same way, so the object `rdfToJs` returns
fits the type `shaclToType` generates, and `jsToRdf` takes that same object back.
