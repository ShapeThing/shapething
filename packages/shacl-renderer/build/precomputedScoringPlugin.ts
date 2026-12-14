import path from "node:path";
import { runnerImport } from "vite-plus";
import { ttlQuadsPlugin } from "./ttlQuadsPlugin.ts";

/**
 * `import precomputed from "virtual:precomputed-scoring"` - what the build computes about the
 * bundled widgets' scoring graph (see src/scoring/precomputed.ts): their matchers validated, and
 * the value side of their data graph shapes as a table. Computed by running
 * src/scoring/precompute.ts - the renderer's own scoring code and SHACL engine - in Node, through
 * Vite's module runner, so it resolves `@/` and `?quads` imports as the bundle does. A malformed
 * matcher fails the build here. Works in both the Vite dev server (which reloads it when one of
 * the turtle files changes) and `vp pack`.
 */
export function precomputedScoringPlugin(root: string) {
  const id = "virtual:precomputed-scoring";
  const resolvedId = `\0${id}`;
  return {
    name: "precomputed-scoring",
    resolveId(source: string) {
      return source === id ? resolvedId : null;
    },
    async load(this: { addWatchFile?: (file: string) => void }, loadId: string) {
      if (loadId !== resolvedId) return null;
      const { module } = await runnerImport<typeof import("../src/scoring/precompute.ts")>(
        path.join(root, "src/scoring/precompute.ts"),
        {
          configFile: false,
          root,
          logLevel: "silent",
          resolve: { alias: { "@": path.join(root, "src") } },
          plugins: [ttlQuadsPlugin(root)],
        },
      );
      const { precomputed, files } = await module.precomputeDefaultScoring();
      for (const file of files) this.addWatchFile?.(path.join(root, file));
      return `export default ${JSON.stringify(precomputed)};`;
    },
  };
}
