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
import { GROUP } from "../../shacl/subjectPages.tsx";
import { individualIndex } from "../../owl/ClassIndividuals.tsx";
import { classPropertyTree, propertyIndex, type PropertyIndex } from "../../owl/propertyIndex.ts";
import { labelsFor, resourceTerms } from "../../hierarchy/queries.ts";
import { hierarchiesOfShapes } from "../../hierarchy/shapesGraphs.ts";
import { navigation, placementOf, type Navigation } from "../navigation/navigation.ts";
import { classPath, resourcePath, subjectPath } from "../paths.ts";

// What the search finds: everything with a page. Every node the sidebar has a page for, the
// properties, queries and rules of its shapes, and the properties and individuals of its classes.
// `kind` is a message id.
export type SearchEntry = {
  term: Resource;
  kind: string;
  path: string;
  origin: "managed" | "imported";
  // A shape's property, query or rule: the list tab it is in, for its fallback label.
  tab?: ListTab;
  // A member's page is on another's page: a shape's (its property, query or rule) or a class's
  // (its property or individual).
  parent?: Resource;
  // A class's property or individual: RDA has tens of thousands, so their label, path and origin
  // are only worked out when the query could find them, see Search.
  ofClass?: true;
  // A data graph's resource: its labels by its hierarchy's own label path, in every language, for
  // Search to pick from (see resourceEntries).
  labels?: Term[];
};

// A value worked out on first use, then kept.
const once = <T>(make: () => T) => {
  let value: { made: T } | undefined;
  return () => (value ??= { made: make() }).made;
};

export type ClassMembers = {
  properties: PropertyIndex;
  individuals: Map<string, NamedNode[]>;
};

// What searchEntries needs besides the navigation, loaded together.
export const classMembers = (dataModel: DataModel): Promise<ClassMembers> =>
  cached(dataModel.store, "search-class-members", async () => {
    const [properties, individuals] = await Promise.all([
      propertyIndex(dataModel),
      individualIndex(dataModel),
    ]);
    return { properties, individuals };
  });

const factory = new DataFactory();

const kindLabels = { class: "kind-class", shape: "kind-shape" };

// The sidebar's link (see Sidebar's linkTo): a class that is its own shape opens as the shape.
function nodePath(node: TreeNode, segment: string): string {
  const origin = node.origin ?? "imported";
  if (node.alsoShape) return subjectPath(origin, "shape", segment);
  if (node.kind === "class") return classPath(origin, segment);
  return subjectPath(origin, node.kind ?? "shape", segment);
}

const flatten = (nodes: TreeNode[]): TreeNode[] =>
  nodes.flatMap((node) => [node, ...flatten(node.children)]);

// What a shape holds that has a page below its own.
export const members = [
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

// Word prefixes, not every substring of every word ("full"): RDA's tens of thousands of
// definitions, in some twenty languages, took seconds that way. A label still matches anywhere in
// it, see searchMatches.
const indexOptions = { tokenize: "forward" } as const;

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
        const index = new TextStore({ store: copy, indexOptions });
        await index.reindex();
        return index;
      })();
  textStores.set(store, texts);
  return texts;
}

// Everything a search needs, made ahead while the browser is idle, so the first letter typed finds
// it ready. TextStore indexes in slices, so this never holds up the page for long. For a data graph,
// `shapes` (its shapes graphs, see ShapesGraphsContext) adds the resources of its hierarchy.
export function prepareSearch(dataModel: DataModel, shapes?: Promise<RdfStore>): Promise<unknown> {
  const prepared: Promise<unknown>[] = [
    navigation(dataModel),
    classMembers(dataModel),
    textStore(dataModel),
  ];
  if (shapes) prepared.push(shapes.then((store) => resourceEntries(dataModel, store)));
  return Promise.all(prepared);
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

// Each node once, at the first place it is found: the tree's order, then the shapes' members, then
// the classes'.
export function searchEntries(
  dataModel: DataModel,
  navigation: Navigation,
  { properties, individuals }: ClassMembers,
): SearchEntry[] {
  const entries = new Map<string, SearchEntry>();
  const add = (entry: SearchEntry) => {
    const key = termKey(entry.term);
    if (!entries.has(key)) entries.set(key, entry);
  };

  const nodes = flatten([
    ...navigation.classes,
    ...navigation.shapesWithoutClass,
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
          parent: node.term,
        });
      }
    }
    // The groups its properties are in, and the groups those are in: each on the Properties tab
    // of the first shape that uses it.
    const seen = new Set<string>();
    let groups = dataModel.store
      .getQuads(node.term, sh("property"))
      .flatMap(({ object }) => dataModel.store.getQuads(object as Resource, sh("group")));
    while (groups.length) {
      const next: Quad[] = [];
      for (const { object: group } of groups) {
        if (group.termType !== "NamedNode" && group.termType !== "BlankNode") continue;
        if (seen.has(termKey(group))) continue;
        seen.add(termKey(group));
        add({
          term: group,
          kind: "kind-group",
          path: `${shapePath}/properties/${GROUP}/${termToSegment(group, dataModel)}`,
          origin: placementOf(dataModel, group).origin ?? "imported",
          parent: node.term,
        });
        next.push(...dataModel.store.getQuads(group, sh("group")));
      }
      groups = next;
    }
  }

  // A class's properties and individuals, on its page in the Knowledge perspective: each in its
  // own origin, under the first class that lists it.
  const member = (
    term: NamedNode,
    kind: string,
    classPage: () => string,
    tab: string,
    parent: Resource,
  ) => {
    const path = once(() => `${classPage()}/${tab}/${termToSegment(term, dataModel)}`);
    const origin = once(() => placementOf(dataModel, term).origin ?? "imported");
    add({
      term,
      kind,
      get path() {
        return path();
      },
      get origin() {
        return origin();
      },
      parent,
      ofClass: true,
    });
  };
  const classes = nodes
    .filter((node) => node.kind === "class")
    .map((node) => ({
      term: node.term,
      page: once(() => classPath(node.origin ?? "imported", termToSegment(node.term, dataModel))),
    }));
  for (const { term, page } of classes) {
    for (const property of flatten(classPropertyTree(properties, term))) {
      if (property.term.termType !== "NamedNode") continue;
      member(property.term, "kind-property", page, "properties", term);
    }
  }
  for (const { term, page } of classes) {
    for (const individual of individuals.get(termKey(term)) ?? []) {
      member(individual, "kind-individual", page, "individuals", term);
    }
  }

  return [...entries.values()];
}

// The resources of a data graph, as its Resources tree shows them: the members of the classes its
// shapes graph's shapes target (see hierarchiesOfShapes), each on its page under /data. Their
// labels follow the hierarchy's own label path, so a result reads as its row does. A resource found
// by one of its property values matches through the text index, like any other node (textMatches).
// Cached per store and shapes store: a search dialog that suspends on it must see the same promise
// again, or it would start over on every retry.
const shapesIds = new WeakMap<RdfStore, number>();
let nextShapesId = 0;

export function resourceEntries(
  dataModel: DataModel,
  shapesStore: RdfStore,
): Promise<SearchEntry[]> {
  let id = shapesIds.get(shapesStore);
  if (id === undefined) shapesIds.set(shapesStore, (id = nextShapesId++));
  return cached(dataModel.store, `search-resources ${id}`, () =>
    buildResourceEntries(dataModel, shapesStore),
  );
}

async function buildResourceEntries(
  dataModel: DataModel,
  shapesStore: RdfStore,
): Promise<SearchEntry[]> {
  const entries = new Map<string, SearchEntry>();
  for (const hierarchy of hierarchiesOfShapes(shapesStore)) {
    const terms = await resourceTerms(dataModel.store, hierarchy);
    const labels = await labelsFor(dataModel.store, hierarchy, terms);
    for (const term of terms) {
      const key = termKey(term);
      if (entries.has(key)) continue;
      entries.set(key, {
        term,
        kind: "kind-resource",
        path: resourcePath(termToSegment(term, dataModel)),
        origin: placementOf(dataModel, term).origin ?? "imported",
        labels: labels.get(key) ?? [],
      });
    }
  }
  return [...entries.values()];
}

// No resources, for a data model: settled already, so the search dialog opens at once (React's use()
// reads a promise's status) rather than after a render that waited for it.
export const noResources = Object.assign(Promise.resolve([] as SearchEntry[]), {
  status: "fulfilled",
  value: [] as SearchEntry[],
});

// Every word of the query is in the label or the IRI, or the text index found one of its texts
// (`text`). First those whose label starts with the query, then those whose label has every word,
// then those whose IRI has them too, then those only a text matches; within each the data model's
// own first, then the index's order.
export const queryWords = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

export function searchMatches<T extends { origin: string }>(
  entries: T[],
  query: string,
  // Undefined: the entry can not match, without working out its label.
  texts: (entry: T, index: number) => { label: string; iri: string; text?: string } | undefined,
  limit = 50,
): T[] {
  const words = queryWords(query);
  if (words.length === 0) return [];
  const scored = entries.flatMap((entry, index) => {
    const found = texts(entry, index);
    if (!found) return [];
    const { label, iri, text } = found;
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

// The text that matched, to show why an entry was found; none when its label already has every
// word of the query.
export function matchingText(label: string, text: string | undefined, query: string) {
  const lower = label.toLowerCase();
  return queryWords(query).every((word) => lower.includes(word)) ? undefined : text;
}
