import { astroLoader } from "@shapething/shacl-renderer/astro";
import { glob } from "astro/loaders";
import { defineCollection, z } from "astro:content";
import { OntologyTermSchema } from "./term";

// public/index.ttl is the ShapeThing ontology, written by the ontology integration in astro.config.mjs.
const terms = defineCollection({
  loader: astroLoader({
    shapes: "./src/rdf/.shapes/term.ttl",
    data: "./public/index.ttl",
    languages: ["en"],
    schemaFile: "./src/term.ts",
  }),
  schema: OntologyTermSchema,
});

const pages = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/data/pages" }),
  schema: z.object({
    title: z.string(),
  }),
});

// The documentation of each package, in packages/{directory}/docs. The id is the path without
// .md or .mdx: shacl-renderer/docs/01-install. docs/index.md is the package page: its title is the name of
// the package for people, with the order of the package and its tab in the playground, read by
// src/data/packages.ts.
const docs = defineCollection({
  loader: glob({
    pattern: "*/docs/**/*.{md,mdx}",
    base: "../../packages",
    generateId: ({ entry }) => entry.replace(/\.mdx?$/, ""),
  }),
  schema: z.object({
    title: z.string(),
    order: z.number().optional(),
    example: z.string().optional(),
  }),
});

export const collections = { terms, pages, docs };
