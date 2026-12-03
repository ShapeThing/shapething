import type { NamedNode, Quad, Term } from "@rdfjs/types";
import { sh } from "@shapething/shacl-renderer";
import { defaultSearchTerm, TextStore } from "@shapething/textstore";
import { DataFactory } from "rdf-data-factory";
import { RdfStore } from "rdf-stores";
import { cached, predecessorOf } from "../../data-model/storeCache.ts";
import type { DataModel } from "../../data-model/loadDataModel.ts";
import { termKey, type Resource } from "../../data-model/rdf.ts";
import { termToSegment } from "../../data-model/segments.ts";
import type { TreeNode } from "../../data-model/tree.ts";
import { listTabs, type ListTab } from "../../shacl/listTabs.ts";
import type { Navigation } from "../navigation/navigation.ts";
import { classPath, subjectPath } from "../paths.ts";

// What the search finds: every node the sidebar has a page for, and the properties, queries and
// rules of its shapes. `kind` is a message id.
export type SearchEntry = {
  term: Resource;
  kind: string;
  path: string;
  origin: "managed" | "imported";
  // A property, query or rule: the list tab it is in, for its fallback label, and its shape.
  tab?: ListTab;
  shape?: Resource;
};

const factory = new DataFactory();

const kindLabels = { class: "kind-class", shape: "kind-shape", group: "kind-group" };

// The sidebar's link (see Sidebar's linkTo): a class that is its own shape opens as the shape.
function nodePath(node: TreeNode, segment: string): string {
  const origin = node.origin ?? "imported";
  if (node.alsoShape) return subjectPath(origin, "shape", segment);
  if (node.kind === "class") return classPath(origin, segment);
  return subjectPath(origin, node.kind ?? "shape", segment);
}

const flatten = (nodes: TreeNode[]): TreeNode[] =>
  nodes.flatMap((node) => [node, ...flatten(node.children)]);

const members = [
  {
    tab: listTabs.properties,
    predicate: sh("property"),
    path: "properties",
    kind: "kind-property",
  },
  { tab: listTabs.queries, predicate: sh("sparql"), path: "queries", kind: "kind-query" },
  { tab: listTabs.rules, predicate: sh("rule"), path: "rules", kind: "kind-rule" },
];

// The text index of a data model: one per data model, indexed once, on the first search. An edit
// gives the data model a new store (see commitEdit) that only differs in the data model's own
// graph, so the index the store it replaced had is carried over and updated with that difference.
// It holds a copy of the quads with a literal, the only ones it searches.
const textStores = new WeakMap<RdfStore, Promise<TextStore>>();

const has = (store: RdfStore, { subject, predicate, object, graph }: Quad) =>
  store.countQuads(subject, predicate, object, graph) > 0;

const literalQuads = (store: RdfStore, graph?: NamedNode) =>
  store.getQuads(null, null, null, graph).filter(({ object }) => object.termType === "Literal");

function textStore({ store, dataModelIRI }: DataModel): Promise<TextStore> {
  let texts = textStores.get(store);
  if (texts) return texts;
  let older = predecessorOf(store);
  while (older && !textStores.has(older)) older = predecessorOf(older);
  const base = older && textStores.get(older);
  texts = base
    ? base.then((index) => {
        const before = literalQuads(older!, dataModelIRI);
        const after = literalQuads(store, dataModelIRI);
        for (const quad of before) if (!has(store, quad)) index.removeQuad(quad);
        for (const quad of after) if (!has(older!, quad)) index.addQuad(quad);
        return index;
      })
    : (async () => {
        const copy = RdfStore.createDefault();
        for (const quad of literalQuads(store)) copy.addQuad(quad);
        const index = new TextStore({ store: copy });
        await index.reindex();
        return index;
      })();
  textStores.set(store, texts);
  return texts;
}

// What the text index finds for the query: per node, the first matching text it has. A blank
// node's text counts for the nodes it hangs from too, up to one with a page of its own (a
// sh:property's [ sh:path ... ; sh:name ... ] for its shape, say).
// No query, no matches: settled already, so the search dialog opens at once, ready for typing,
// instead of after a render that waited for it (React's use() reads a promise's status).
const noMatches = Object.assign(Promise.resolve(new Map<string, string>()), {
  status: "fulfilled",
  value: new Map<string, string>(),
});

export function textMatches(dataModel: DataModel, query: string): Promise<Map<string, string>> {
  if (!query) return noMatches;
  const { store } = dataModel;
  return cached(store, `search-text@${query}`, async () => {
    const matches = new Map<string, string>();
    const texts = await textStore(dataModel);
    const quads = await new Promise<Quad[]>((resolve, reject) => {
      const found: Quad[] = [];
      texts
        .match(null, defaultSearchTerm, factory.literal(query))
        .on("data", (quad: Quad) => found.push(quad))
        .on("end", () => resolve(found))
        .on("error", reject);
    });
    for (const { subject, object } of quads) {
      const seen = new Set<string>();
      let nodes: Term[] = [subject];
      while (nodes.length) {
        const next: Term[] = [];
        for (const node of nodes) {
          const key = termKey(node as Resource);
          if (seen.has(key)) continue;
          seen.add(key);
          if (!matches.has(key)) matches.set(key, object.value);
          if (node.termType === "BlankNode") {
            next.push(...store.getQuads(null, null, node).map((quad) => quad.subject));
          }
        }
        nodes = next;
      }
    }
    return matches;
  });
}

// Each node once, at the first place it is found: the tree's order, then the shapes' members.
export function searchEntries(dataModel: DataModel, navigation: Navigation): SearchEntry[] {
  const entries = new Map<string, SearchEntry>();
  const add = (entry: SearchEntry) => {
    const key = termKey(entry.term);
    if (!entries.has(key)) entries.set(key, entry);
  };

  const nodes = flatten([
    ...navigation.classes,
    ...navigation.shapesWithoutClass,
    ...navigation.groups,
    ...navigation.anonymousClasses,
  ]).filter((node) => node.kind && !node.inert);

  for (const node of nodes) {
    const path = nodePath(node, termToSegment(node.term, dataModel));
    const origin = node.origin ?? "imported";
    add({
      term: node.term,
      kind: node.alsoShape ? "kind-class-and-shape" : kindLabels[node.kind!],
      path,
      origin,
    });
  }

  for (const node of nodes) {
    if (node.kind !== "shape" && !node.alsoShape) continue;
    const shapePath = nodePath(node, termToSegment(node.term, dataModel));
    for (const { tab, predicate, path, kind } of members) {
      for (const { object } of dataModel.store.getQuads(node.term, predicate)) {
        if (object.termType !== "NamedNode" && object.termType !== "BlankNode") continue;
        add({
          term: object,
          kind,
          path: `${shapePath}/${path}/${termToSegment(object, dataModel)}`,
          origin: node.origin ?? "imported",
          tab,
          shape: node.term,
        });
      }
    }
  }

  return [...entries.values()];
}

// Every word of the query is in the label or the IRI, or the text index found one of its texts
// (`text`). First those whose label starts with the query, then those whose label has every word,
// then those whose IRI has them too, then those only a text matches; within each the data model's
// own first, then the index's order.
export function searchMatches<T extends { origin: string }>(
  entries: T[],
  query: string,
  texts: (entry: T) => { label: string; iri: string; text?: string },
  limit = 50,
): T[] {
  const words = queryWords(query);
  if (words.length === 0) return [];
  const scored = entries.flatMap((entry, index) => {
    const { label, iri, text } = texts(entry);
    const lower = label.toLowerCase();
    const named = `${lower} ${iri.toLowerCase()}`;
    const tier = lower.startsWith(words.join(" "))
      ? 0
      : words.every((word) => lower.includes(word))
        ? 1
        : words.every((word) => named.includes(word))
          ? 2
          : text !== undefined
            ? 3
            : undefined;
    if (tier === undefined) return [];
    const own = entry.origin === "managed" ? 0 : 1;
    return [{ entry, rank: [tier, own, index] }];
  });
  scored.sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.rank[2] - b.rank[2]);
  return scored.slice(0, limit).map(({ entry }) => entry);
}

const queryWords = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

// The text that matched, to show why an entry was found; none when its label already has every
// word of the query.
export function matchingText(label: string, text: string | undefined, query: string) {
  const lower = label.toLowerCase();
  return queryWords(query).every((word) => lower.includes(word)) ? undefined : text;
}
