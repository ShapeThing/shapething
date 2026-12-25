import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute, join } from "node:path";
import { defineConfig, type Plugin } from "vite";

// Dependencies resolve from the consumer's own node_modules, except these: pretty-turtle is patched
// in this monorepo (patches/), and a patch doesn't reach the consumers of the published package.
// Unpatched it writes triple terms (RDF 1.2) that read back as something else. The other two are
// what it needs itself.
const BUNDLED = ["@jeswr/pretty-turtle", "rdf-string-ttl", "rdf-data-factory"];

// The licenses (MIT) of the bundled packages have to be in the copy.
const licenses = (): Plugin => ({
  name: "licenses",
  generateBundle() {
    let require = createRequire(import.meta.url);
    const texts = BUNDLED.map((name) => {
      // Each is a dependency of the one before it, so it resolves from there.
      const entry = require.resolve(name);
      require = createRequire(entry);
      const folder = entry.slice(0, entry.lastIndexOf(join("node_modules", name)));
      const root = join(folder, "node_modules", name);
      const file = name === "@jeswr/pretty-turtle" ? "LICENSE" : "LICENSE.txt";
      return `${name}\n\n${readFileSync(join(root, file), "utf8").trim()}\n`;
    });
    this.emitFile({
      type: "asset",
      fileName: "THIRD-PARTY-LICENSES.txt",
      source: texts.join(`\n${"-".repeat(80)}\n\n`),
    });
  },
});

export default defineConfig({
  plugins: [licenses()],
  build: {
    target: "esnext",
    outDir: "dist",
    lib: {
      entry: {
        LocalStore: "lib/LocalStore.ts",
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    // pretty-turtle is CommonJS and requires N3, which stays an import of the ES module.
    commonjsOptions: { esmExternals: true },
    rollupOptions: {
      external: (id) =>
        !id.startsWith(".") && !id.startsWith("\0") && !isAbsolute(id) && !BUNDLED.includes(id),
    },
  },
});
