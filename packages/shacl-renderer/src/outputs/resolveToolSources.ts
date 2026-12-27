import type { Quad } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { resolveRdfSource } from "@/preprocess/resolveRdfSources.ts";
import { addListPathMemberShapes } from "@/structure/listPathMemberShapes.ts";
import type { RdfSource } from "@/types/RdfSource.ts";

type Resolved<T> = { [K in keyof T]-?: undefined extends T[K] ? RdfStore | undefined : RdfStore };

/**
 * Resolves the graphs a tool is given - any RdfSource, as the renderer's own graph props take -
 * into RdfStores, the same way the renderer does: owl:imports followed, an RdfStore copied (so a
 * caller's store is never written to), a URL dereferenced once even when several graphs name it.
 * An undefined entry stays undefined. Without `enableOwlImports` the imports are left as they are.
 */
export async function resolveToolSources<T extends Record<string, RdfSource | undefined>>(
  sources: T,
  { enableOwlImports = true }: { enableOwlImports?: boolean } = {},
): Promise<Resolved<T>> {
  const quadCache = new Map<string, Promise<Quad[]>>();
  const entries = await Promise.all(
    Object.entries(sources).map(async ([key, source]) => [
      key,
      source === undefined
        ? undefined
        : await resolveRdfSource(
            source,
            quadCache,
            undefined,
            undefined,
            undefined,
            enableOwlImports,
          ),
    ]),
  );
  const resolved = Object.fromEntries(entries) as Resolved<T> & { shapesGraph?: RdfStore };
  // As preprocessing does for the renderer - the store is this function's own copy.
  if (resolved.shapesGraph) addListPathMemberShapes(resolved.shapesGraph);
  return resolved;
}
