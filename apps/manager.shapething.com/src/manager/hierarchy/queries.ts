import type { Term } from "@rdfjs/types";
import { rdf, select } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { cached } from "../data-model/storeCache.ts";
import { sparqlTerm, type Hierarchy } from "./roles.ts";
import { withSubClasses } from "./subClasses.ts";

// A row of a hierarchy's tree: a node, whether there are nodes below it, and the label it is
// sorted by among its siblings.
export type HierarchyRow = { term: Resource; hasChildren: boolean; sortLabel?: string };

// Without a shui:LabelRole, what most data names its things with.
const defaultLabel =
  "<http://www.w3.org/2004/02/skos/core#prefLabel>|<http://www.w3.org/2000/01/rdf-schema#label>";
const labelPath = (hierarchy: Hierarchy) => hierarchy.label ?? defaultLabel;

// How to label a classification value (a chip's concept scheme): the shui:LabelRole of the shape
// targeting the value's class (see classificationLabel), so a scheme's own dct:title is found even
// though the hierarchy's rows are labelled with their concepts' skos:prefLabel.
const classificationLabelPath = (hierarchy: Hierarchy) =>
  hierarchy.classificationLabel ?? labelPath(hierarchy);

// An instance of the hierarchy's classes, or of a class below them: only those are in its tree, so a
// link to something else (another kind of thing, or a mapping to another vocabulary) leads nowhere
// in it.
const member = (variable: string, { memberClasses }: Hierarchy, store: RdfStore) =>
  `?${variable} a ?${variable}Class . FILTER(?${variable}Class IN (${withSubClasses(memberClasses, store).map(sparqlTerm).join(", ")}))`;

const hierarchyKey = (hierarchy: Hierarchy) =>
  `${termKey(hierarchy.shape)} ${hierarchy.up ?? "flat"}`;

// The shape of the tree for a filter: which nodes are in it, what is below each (by its key) and
// what is at the top. From three plain queries - the members the filter lets through, every link
// up, and what the root role names a top - with the rest worked out here: Comunica answers those
// in milliseconds, where checking a node's parents or children inside a query (FILTER EXISTS)
// takes it seconds.
export type Index = {
  children: Map<string, Resource[]>;
  roots: Resource[];
  // Every member by its key, and every link between members, for the graph (HierarchyGraph).
  nodes: Map<string, Resource>;
  links: { node: Resource; above: Resource }[];
};

// Every link up, whatever the filters: loaded once per store. A flat list (no parent or child
// role) has none: every member is a root.
const linksOf = (store: RdfStore, hierarchy: Hierarchy) =>
  hierarchy.up === undefined
    ? Promise.resolve([])
    : cached(store, `hierarchy links ${hierarchyKey(hierarchy)}`, () =>
        select(`SELECT DISTINCT ?node ?above WHERE { ?node ${hierarchy.up} ?above }`, store),
      );

// What the root role names a top: loaded once per store.
const topsOf = (store: RdfStore, hierarchy: Hierarchy) =>
  cached(store, `hierarchy tops ${hierarchyKey(hierarchy)}`, async () =>
    hierarchy.root
      ? select(`SELECT DISTINCT ?node WHERE { ?node ${hierarchy.root} ?top }`, store)
      : [],
  );

function indexOf(store: RdfStore, hierarchy: Hierarchy, filter: string): Promise<Index> {
  return cached(store, `hierarchy index ${hierarchyKey(hierarchy)} ${filter}`, async () => {
    const [members, links, tops] = await Promise.all([
      // `filter` is a pattern over ?this (facetShape.ts).
      select(
        `SELECT DISTINCT ?this WHERE { ${member("this", hierarchy, store)} ${filter} }`,
        store,
      ),
      linksOf(store, hierarchy),
      filter ? Promise.resolve([]) : topsOf(store, hierarchy),
    ]);
    const nodes = new Map(
      members.map(({ this: node }) => [termKey(node as Resource), node as Resource]),
    );
    const children = new Map<string, Map<string, Resource>>();
    const below = new Set<string>();
    const kept: Index["links"] = [];
    for (const { node, above } of links) {
      const nodeKey = termKey(node as Resource);
      const aboveKey = termKey(above as Resource);
      if (nodeKey === aboveKey || !nodes.has(nodeKey) || !nodes.has(aboveKey)) continue;
      let list = children.get(aboveKey);
      if (!list) children.set(aboveKey, (list = new Map()));
      kept.push({ node: node as Resource, above: above as Resource });
      list.set(nodeKey, nodes.get(nodeKey)!);
      below.add(nodeKey);
    }
    // What the root role names a top, without anything above it in the tree; else, or with
    // filters (which leave out what is above), whatever has nothing above it.
    const topKeys = new Set(tops.map(({ node }) => termKey(node as Resource)));
    const fromRoots = [...nodes].filter(([key]) => topKeys.has(key) && !below.has(key));
    const roots = fromRoots.length > 0 ? fromRoots : [...nodes].filter(([key]) => !below.has(key));
    return {
      children: new Map([...children].map(([key, list]) => [key, [...list.values()]])),
      roots: roots.map(([, node]) => node),
      nodes,
      links: kept,
    };
  });
}

const batchSize = 1000;

// The labels of the terms along `path`, in every language, a batch of IRIs per query.
async function labelsOf(
  store: RdfStore,
  terms: Resource[],
  path: string,
): Promise<Map<string, Term[]>> {
  const labels = new Map<string, Term[]>(terms.map((term) => [termKey(term), []]));
  const named = terms.filter((term) => term.termType === "NamedNode");
  for (let start = 0; start < named.length; start += batchSize) {
    const values = named
      .slice(start, start + batchSize)
      .map(sparqlTerm)
      .join(" ");
    const rows = await select(
      `SELECT ?node ?label WHERE { VALUES ?node { ${values} } ?node ${path} ?label }`,
      store,
    );
    for (const { node, label } of rows) labels.get(termKey(node as Resource))?.push(label!);
  }
  return labels;
}

// One of a row's shui:ClassificationRole values (such as a concept's skos:inScheme) with the labels
// of the value, so the row can show it as a chip.
export type RowClassification = { term: Resource; labels: Term[] };

// The classification values of each term, the labels of those values alongside them. A hierarchy
// without the role has none. The value is another node than the row itself, so its labels load
// apart from the row's own.
async function classificationsOf(
  store: RdfStore,
  hierarchy: Hierarchy,
  terms: Resource[],
): Promise<Map<string, RowClassification[]>> {
  const classifications = new Map<string, RowClassification[]>(
    terms.map((term) => [termKey(term), []]),
  );
  const path = hierarchy.classification;
  const named = path ? terms.filter((term) => term.termType === "NamedNode") : [];
  for (let start = 0; start < named.length; start += batchSize) {
    const values = named
      .slice(start, start + batchSize)
      .map(sparqlTerm)
      .join(" ");
    const rows = await select(
      `SELECT DISTINCT ?node ?classification WHERE { VALUES ?node { ${values} } ?node ${path} ?classification }`,
      store,
    );
    for (const { node, classification } of rows) {
      const list = classifications.get(termKey(node as Resource));
      const value = classification as Resource;
      // The same scheme twice (stated twice, or both ways round) is one chip.
      if (list && !list.some((entry) => entry.term.equals(value))) {
        list.push({ term: value, labels: [] });
      }
    }
  }
  const values = [
    ...new Map(
      [...classifications.values()].flat().map(({ term }) => [termKey(term), term]),
    ).values(),
  ];
  const labels = await labelsOf(store, values, classificationLabelPath(hierarchy));
  for (const list of classifications.values()) {
    for (const entry of list) entry.labels = labels.get(termKey(entry.term)) ?? [];
  }
  return classifications;
}

const primary = (language: string) => language.split("-")[0]!.toLowerCase();

// The label to sort by: the first, by value, in `language`, else the first in any.
function sortLabel(labels: Term[], language: string): string | undefined {
  const values = (list: Term[]) => list.map(({ value }) => value).sort();
  const inLanguage = labels.filter(
    (label) => label.termType === "Literal" && primary(label.language) === primary(language),
  );
  return values(inLanguage)[0] ?? values(labels)[0];
}

const bySortLabel = (a: HierarchyRow, b: HierarchyRow) =>
  a.sortLabel === b.sortLabel
    ? a.term.value.localeCompare(b.term.value)
    : a.sortLabel === undefined
      ? 1
      : b.sortLabel === undefined
        ? -1
        : a.sortLabel.localeCompare(b.sortLabel);

// The rows below `parent`, or the top rows without one, sorted by their label in `language`,
// what others can be in before the rest (parentClasses).
// Per store, so an edit loads them again.
export function levelOf(
  store: RdfStore,
  hierarchy: Hierarchy,
  language: string,
  filter: string,
  parent?: Resource,
): Promise<HierarchyRow[]> {
  const key = `hierarchy level ${hierarchyKey(hierarchy)} ${language} ${parent ? termKey(parent) : ""} ${filter}`;
  return cached(store, key, async () => {
    const index = await indexOf(store, hierarchy, filter);
    const nodes = parent ? (index.children.get(termKey(parent)) ?? []) : index.roots;
    const labels = await labelsOf(store, nodes, labelPath(hierarchy));
    const parents = withSubClasses(hierarchy.parentClasses ?? [], store);
    const isParent = ({ term }: HierarchyRow) =>
      parents.some((cls) => store.countQuads(term, rdf("type"), cls, null) > 0);
    return nodes
      .map((term) => ({
        term,
        hasChildren: index.children.has(termKey(term)),
        sortLabel: sortLabel(labels.get(termKey(term)) ?? [], language),
      }))
      .sort((a, b) => Number(isParent(b)) - Number(isParent(a)) || bySortLabel(a, b));
  });
}

// Every node below `node` that has nodes below it itself, each as the path down to it from there:
// the rows to open to show everything below a row. A node under two parents is on both paths; one
// that is above itself is followed once.
export async function branchesBelow(
  store: RdfStore,
  hierarchy: Hierarchy,
  filter: string,
  node: Resource,
): Promise<Resource[][]> {
  const { children } = await indexOf(store, hierarchy, filter);
  const branches: Resource[][] = [];
  const walk = (at: Resource, path: Resource[], above: Set<string>) => {
    for (const child of children.get(termKey(at)) ?? []) {
      const key = termKey(child);
      if (above.has(key) || !children.has(key)) continue;
      const below = [...path, child];
      branches.push(below);
      walk(child, below, new Set(above).add(key));
    }
  };
  walk(node, [], new Set([termKey(node)]));
  return branches;
}

// The path from a root of the hierarchy down to `node`: its ancestors, top first, excluding the
// node itself. Empty for a node the hierarchy does not hold, or one with nothing above it (a root
// of its own, shown on its page alone). One parent is followed when a node has several.
export function ancestorsOf(
  store: RdfStore,
  hierarchy: Hierarchy,
  node: Resource,
): Promise<Resource[]> {
  return cached(
    store,
    `hierarchy ancestors ${hierarchyKey(hierarchy)} ${termKey(node)}`,
    async () => {
      // A flat list has nothing above anything.
      if (hierarchy.up === undefined) return [];
      const index = await indexOf(store, hierarchy, "");
      const nodeKey = termKey(node);
      if (!index.nodes.has(nodeKey)) return [];
      // The first parent of each node, so a node with several parents still has one path.
      const above = new Map<string, Resource>();
      for (const link of index.links) {
        const key = termKey(link.node);
        if (!above.has(key)) above.set(key, link.above);
      }
      const path: Resource[] = [node];
      const seen = new Set([nodeKey]);
      for (let key = nodeKey; ;) {
        const parent = above.get(key);
        if (!parent) break;
        const parentKey = termKey(parent);
        if (seen.has(parentKey)) break;
        seen.add(parentKey);
        path.unshift(parent);
        key = parentKey;
      }
      return path.length > 1 ? path.slice(0, -1) : [];
    },
  );
}

// How many resources the filter lets through: the tree's own index, so the two share a query.
export const countOf = (store: RdfStore, hierarchy: Hierarchy, filter: string): Promise<number> =>
  cached(
    store,
    `hierarchy count ${hierarchyKey(hierarchy)} ${filter}`,
    async () => (await indexOf(store, hierarchy, filter)).nodes.size,
  );

// Every resource of the hierarchy's classes, in the data graph: what its Resources tree shows, each
// with a page of its own (the search lists them all, see searchIndex's resourceEntries). Loaded once
// per store and hierarchy.
export const resourceTerms = (store: RdfStore, hierarchy: Hierarchy): Promise<Resource[]> =>
  cached(store, `hierarchy resources ${hierarchyKey(hierarchy)}`, async () => {
    const rows = await select(
      `SELECT DISTINCT ?this WHERE { ${member("this", hierarchy, store)} }`,
      store,
    );
    return rows.map(({ this: term }) => term as Resource);
  });

// The labels of the terms by the hierarchy's own label path, in every language (the caller picks
// one), so a search result reads as its row does.
export const labelsFor = (store: RdfStore, hierarchy: Hierarchy, terms: Resource[]) =>
  labelsOf(store, terms, labelPath(hierarchy));

// What a row shows besides its place: its labels, in every language (the row picks one), and the
// shui:ClassificationRole values it belongs to (shown as chips). Loaded for the rows on screen
// only, a batch at a time (details.ts).
export type RowDetails = { labels: Term[]; classifications: RowClassification[] };

export async function detailsOf(
  store: RdfStore,
  hierarchy: Hierarchy,
  terms: Resource[],
): Promise<Map<string, RowDetails>> {
  const [labels, classifications] = await Promise.all([
    labelsOf(store, terms, labelPath(hierarchy)),
    classificationsOf(store, hierarchy, terms),
  ]);
  return new Map(
    terms.map((term) => {
      const key = termKey(term);
      return [
        key,
        {
          labels: labels.get(key) ?? [],
          classifications: classifications.get(key) ?? [],
        },
      ];
    }),
  );
}

// The whole hierarchy for the graph view: every member the filter lets through with its details
// (HierarchyGraph), where the tree loads a level at a time and only for the rows on screen. The
// index is the tree's own, so the two share a query; the details are the labels and classifications
// of every member at once.
export type HierarchyGraphData = { index: Index; details: Map<string, RowDetails> };

// Drawing every resource of a large data graph - a thesaurus's tens of thousands - would freeze the
// page: ELK lays them out on the main thread (HierarchyGraph). Above this many members the graph is
// not drawn, and the view says so; the filters above narrow what it would show.
export const graphNodeLimit = 2000;

export function graphOf(
  store: RdfStore,
  hierarchy: Hierarchy,
  filter: string,
): Promise<HierarchyGraphData> {
  return cached(store, `hierarchy graph ${hierarchyKey(hierarchy)} ${filter}`, async () => {
    const index = await indexOf(store, hierarchy, filter);
    // Over the limit the graph is not drawn anyway, so its details are not loaded either.
    const details =
      index.nodes.size > graphNodeLimit
        ? new Map<string, RowDetails>()
        : await detailsOf(store, hierarchy, [...index.nodes.values()]);
    return { index, details };
  });
}
