/// <reference types="vitest/config" />
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type ViteDevServer } from "vite-plus";
import react from "@vitejs/plugin-react";
import { typedSparql } from "@shapething/typed-sparql";
import { sparqlConstants } from "./src/manager/data-model/vocabularyConventions.ts";

// `$__name` in a .rq file: a vocabulary convention from vocabularyConventions.ts. Runs on the
// module typedSparql loads, so dev and tests both get it; an unknown name throws, as left alone it
// would be a variable that matches anything.
function sparqlConventions() {
  return {
    name: "sparql-conventions",
    transform(code: string, id: string) {
      if (!id.endsWith(".rq")) return null;
      return code.replace(/\$__(\w+)/g, (_, name: string) => {
        const value = sparqlConstants[name];
        if (value === undefined) throw new Error(`${id}: unknown $__${name}`);
        // Inside the module's JSON string literal.
        return JSON.stringify(value).slice(1, -1);
      });
    },
  };
}

// `virtual:example`: the Turtle files in public/example and the base IRI in its .config. The browser
// can fetch a public file but not list the folder, and a host may not serve a dotfile.
function exampleFiles() {
  const id = "virtual:example";
  const folder = new URL("./public/example/", import.meta.url);
  return {
    name: "example-files",
    // The dev server lists them again when one is added, moved or removed.
    configureServer(server: ViteDevServer) {
      server.watcher.on("all", (event, path) => {
        if (event === "change" || !path.startsWith(fileURLToPath(folder))) return;
        const module = server.moduleGraph.getModuleById(`\0${id}`);
        if (module) server.moduleGraph.invalidateModule(module);
        server.ws.send({ type: "full-reload" });
      });
    },
    resolveId: (source: string) => (source === id ? `\0${id}` : undefined),
    load(loaded: string) {
      if (loaded !== `\0${id}`) return;
      const { baseIri } = JSON.parse(readFileSync(new URL(".config", folder), "utf8"));
      const files = readdirSync(folder, { recursive: true, encoding: "utf8" })
        .map((file) => file.replaceAll("\\", "/"))
        .filter((file) => file.endsWith(".ttl"))
        .sort();
      return `export const baseIri = ${JSON.stringify(baseIri)};
export const files = ${JSON.stringify(files)};`;
    },
  };
}

export default defineConfig({
  plugins: [
    react({
      babel: {
        // Not src/manager yet: it was a package built without the compiler, and the compiler
        // memoizes plain reads of module state (see the renderer's requestGuard.ts).
        plugins: [
          [
            "babel-plugin-react-compiler",
            { sources: (file: string) => !file.includes("/src/manager/") },
          ],
        ],
      },
    }),
    // `import query from "./x.rq"` gives the query string, typed by a generated .rq.d.ts.
    typedSparql(),
    sparqlConventions(),
    exampleFiles(),
  ],
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    passWithNoTests: true,
  },
});
