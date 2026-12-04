---
title: Tools
---

The `./tools` entry point holds SHACL-driven code generation and conversion utilities. They live
in a separate entry so the renderer bundle doesn't pull in their dependencies:

```ts
import { generate, jsToRdf, rdfToJs, shaclToType } from "@shapething/shacl-renderer/tools";
```

- `generate`: generates fake data that conforms to a shape (uses `@faker-js/faker`).
- `jsToRdf` / `rdfToJs`: convert between plain JavaScript objects and RDF, guided by a shape.
- `shaclToType`: generates TypeScript type declarations from node shapes.
