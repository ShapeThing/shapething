import type { NamedNode } from "@rdfjs/types";
import { factory } from "./rdf.ts";

// A local name that reads back unambiguously: no "/", "#", "?".
const LOCAL_NAME = /^[\w.-]*$/;

// The prefixed name with the longest matching namespace, using only the data model's own prefixes
// so that segmentToIri can read it back.
export function compactIri(iri: string, prefixes: Record<string, string>): string | undefined {
  let best: [alias: string, namespace: string] | undefined;
  for (const [alias, namespace] of Object.entries(prefixes)) {
    if (!namespace || !iri.startsWith(namespace)) continue;
    if (!LOCAL_NAME.test(iri.slice(namespace.length))) continue;
    if (!best || namespace.length > best[1].length) best = [alias, namespace];
  }
  return best && `${best[0]}:${iri.slice(best[1].length)}`;
}

// A URL segment names an IRI as a prefixed name when one fits (skos:Concept), else as the full IRI.
// ":" is valid in a path segment, so it stays readable; "/", "#" and the like are encoded.
export function iriToSegment(iri: string, prefixes: Record<string, string>): string {
  return encodeURIComponent(compactIri(iri, prefixes) ?? iri).replaceAll("%3A", ":");
}

export function segmentToIri(segment: string, prefixes: Record<string, string>): NamedNode {
  if (!segment.includes("://")) {
    const colon = segment.indexOf(":");
    const namespace = colon >= 0 ? prefixes[segment.slice(0, colon)] : undefined;
    if (namespace !== undefined) return factory.namedNode(namespace + segment.slice(colon + 1));
  }
  return factory.namedNode(segment);
}

// A page's path with each full IRI in it, as a link from another graph writes it, as iriToSegment
// writes it here: the sidebar's rows know their page by that.
export function compactPath(path: string, prefixes: Record<string, string>): string {
  return path
    .split("/")
    .map((segment) => {
      if (!/%2F%2F/i.test(segment)) return segment;
      const iri = decodeURIComponent(segment);
      return compactIri(iri, prefixes) ? iriToSegment(iri, prefixes) : segment;
    })
    .join("/");
}

// Per prefix map: its namespaces longest first, and what each IRI asked about got. The sidebar and
// the property lists ask for every row, tens of thousands for RDA, each time they render.
const aliasCaches = new WeakMap<
  Record<string, string>,
  { byLength: [alias: string, namespace: string][]; known: Map<string, string | undefined> }
>();

// The alias of the longest namespace an IRI is in, whatever follows it; undefined when it is in none.
export function namespaceAlias(iri: string, prefixes: Record<string, string>): string | undefined {
  let cache = aliasCaches.get(prefixes);
  if (!cache) {
    const byLength = Object.entries(prefixes)
      .filter(([, namespace]) => !!namespace)
      .sort(([, a], [, b]) => b.length - a.length);
    aliasCaches.set(prefixes, (cache = { byLength, known: new Map() }));
  }
  if (cache.known.has(iri)) return cache.known.get(iri);
  const alias = cache.byLength.find(([, namespace]) => iri.startsWith(namespace))?.[0];
  cache.known.set(iri, alias);
  return alias;
}
