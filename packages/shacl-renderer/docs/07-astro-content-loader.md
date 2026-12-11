---
title: Astro content loader
---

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
