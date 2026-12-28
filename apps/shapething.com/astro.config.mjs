// @ts-check
import { buildOntology } from "@shapething/shacl-renderer/internal";
import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";
import { readFile, rm, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { close, createIndex } from "pagefind";
import { fileURLToPath } from "node:url";
import rehypeGlossary from "./src/markdown/rehypeGlossary.ts";

const pagefindTypes = { ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };

// https://astro.build/config
export default defineConfig({
  markdown: {
    rehypePlugins: [rehypeGlossary],
  },
  vite: {
    ssr: {
      // CommonJS that Vite would bundle, as it comes in through @shapething/shacl-renderer, a linked
      // package: its require calls fail in the bundle. It's a dependency of this app for Node to find it.
      external: ["@comunica/query-sparql"],
    },
    resolve: {
      // Docs in .mdx live in packages/{directory}/docs, outside this app: they import the
      // components and examples of the website through this alias.
      alias: { "@website": fileURLToPath(new URL("./src", import.meta.url)) },
    },
  },
  integrations: [
    react(),
    mdx(),
    {
      // The ShapeThing ontology (http://shapething.com/) is built from @shapething/shacl-renderer
      // and served at /index.ttl - functions/_middleware.ts serves it to RDF clients requesting any
      // ontology IRI. Written before the content layer syncs, which reads it for /documentation/ontology.
      name: "shapething-ontology",
      hooks: {
        "astro:config:setup": async ({ config }) => {
          await writeFile(new URL("index.ttl", config.publicDir), await buildOntology());
        },
      },
    },
    {
      // The search of the site (src/components/SiteSearch.astro): Pagefind indexes the built pages
      // into dist/pagefind. Only what is marked data-pagefind-body is indexed: the content of
      // the docs (PackagesLayout) and of the pages with a search prop on Layout. The dev server serves the index of the last build, there is none before one.
      name: "shapething-search",
      hooks: {
        "astro:build:done": async ({ dir, logger }) => {
          const { index } = await createIndex();
          const { page_count } = await index.addDirectory({ path: fileURLToPath(dir) });
          // Entries that aren't pages, such as each term of the ontology: see src/pages/search-records.json.ts.
          const recordsFile = new URL("search-records.json", dir);
          const records = JSON.parse(await readFile(recordsFile, "utf8"));
          for (const record of records) await index.addCustomRecord(record);
          await rm(recordsFile);
          await index.writeFiles({ outputPath: fileURLToPath(new URL("pagefind/", dir)) });
          await close();
          logger.info(`Indexed ${page_count} pages and ${records.length} other entries for search`);
        },
        "astro:server:setup": ({ server }) => {
          const dist = new URL("./dist/", import.meta.url);
          server.middlewares.use("/pagefind/", async (request, response, next) => {
            const path = new URL(request.url ?? "", "http://localhost").pathname;
            try {
              const file = await readFile(new URL(`pagefind${path}`, dist));
              response.setHeader(
                "Content-Type",
                pagefindTypes[extname(path)] ?? "application/octet-stream",
              );
              response.end(file);
            } catch {
              next();
            }
          });
        },
      },
    },
  ],
});
