/// <reference types="vitest/config" />
import { defineConfig } from "vite-plus";
import { typedSparql } from "@shapething/typed-sparql";
import fs from "node:fs/promises";
import { sparqlConstants } from "./src/data-model/vocabularyConventions.ts";

// `vp pack` doesn't understand `?raw` imports (the meta shapes' Turtle) the way Vite's dev server does.
function rawImportFallback() {
  return {
    name: "raw-import-fallback",
    async resolveId(
      this: {
        resolve: (
          source: string,
          importer?: string,
          options?: object,
        ) => Promise<{ id: string } | null>;
      },
      source: string,
      importer: string | undefined,
    ) {
      if (!source.endsWith("?raw")) return null;
      const resolved = await this.resolve(source.slice(0, -"?raw".length), importer, {
        skipSelf: true,
      });
      return resolved ? `${resolved.id}?raw` : null;
    },
    async load(id: string) {
      if (!id.endsWith("?raw")) return null;
      const content = await fs.readFile(id.slice(0, -"?raw".length), "utf-8");
      return `export default ${JSON.stringify(content)};`;
    },
  };
}

// `$__name` in a .rq file: a vocabulary convention from vocabularyConventions.ts. Runs on the
// module typedSparql loads, so dev, tests and the package all get it; an unknown name throws, as
// left alone it would be a variable that matches anything.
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

export default defineConfig({
  // `import query from "./x.rq"` gives the query string, typed by a generated .rq.d.ts.
  plugins: [typedSparql(), sparqlConventions()],
  pack: {
    entry: { index: "src/index.tsx" },
    dts: {
      generator: "tsgo",
    },
    exports: true,
    plugins: [typedSparql(), sparqlConventions(), rawImportFallback()],
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    passWithNoTests: true,
  },
});
