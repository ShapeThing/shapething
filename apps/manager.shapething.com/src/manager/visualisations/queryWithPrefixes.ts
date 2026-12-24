import { sh } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import type { Resource } from "../data-model/rdf.ts";

// The prefixes a query's own text declares, which its results are shown with.
export const prefixesOf = (query: string): Record<string, string> =>
  Object.fromEntries(
    [...query.matchAll(/\bPREFIX\s+([^\s:]*)\s*:\s*<([^<>\s]*)>/gi)].map(
      ([, prefix, namespace]) => [prefix, namespace],
    ),
  );

// A PREFIX line for each prefix a query's node takes from elsewhere (sh:prefixes, sh:declare), but those
// in `own`.
export function prefixLines(store: RdfStore, node: Resource, own = new Set<string>()): string[] {
  const lines = new Map<string, string>();
  for (const { object: declaring } of store.getQuads(node, sh("prefixes"))) {
    for (const { object: declaration } of store.getQuads(declaring, sh("declare"))) {
      const prefix = store.getQuads(declaration, sh("prefix"))[0]?.object.value;
      const namespace = store.getQuads(declaration, sh("namespace"))[0]?.object.value;
      if (prefix === undefined || !namespace || own.has(prefix) || lines.has(prefix)) continue;
      lines.set(prefix, `PREFIX ${prefix}: <${namespace}>`);
    }
  }
  return [...lines.values()];
}

// The query with those lines, to run it. A prefix the query declares itself is left to the query.
export const queryWithPrefixes = (store: RdfStore, node: Resource, query: string): string =>
  [...prefixLines(store, node, new Set(Object.keys(prefixesOf(query)))), query].join("\n");
