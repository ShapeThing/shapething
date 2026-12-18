/// <reference types="vitest/config" />
import { defineConfig } from "vite-plus";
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
  ],
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    passWithNoTests: true,
  },
});
