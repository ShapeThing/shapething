import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import { rdf, sh, type BCP47 } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { iriToSegment } from "../../data-model/prefixes.ts";
import { factory, termKey, type Resource } from "../../data-model/rdf.ts";
import { datasetPages } from "../../owl/classLink.ts";
import { GROUP } from "../../shacl/subjectPages.tsx";
import { labelsIn } from "../../visualisations/labelFunction.ts";
import { subjectPath } from "../paths.ts";
import { itemKindMessage } from "../SubjectHeading.tsx";
import { matchingText, members, queryWords, searchMatches } from "./searchIndex.ts";

// A graph of the host's, to be found by what it is called.
export type SearchedGraph = { iri: NamedNode; file: NamedNode; name: string };

export type DatasetMatch = {
  term: NamedNode;
  label: string;
  // A message id.
  kind: string;
  // The graph it opens in, and the page there; the graph's own without one.
  graph: string;
  page?: string;
  // What it is part of, such as a property's shape.
  parent?: string;
  // The text that was found, when the label is not.
  about?: string;
};

// What each named thing of the dataset says of itself, in every language. The text of a blank node counts
// for what it is part of.
function textsIn(store: RdfStore): Map<string, { texts: string[]; found: string }> {
  const texts = new Map<string, Set<string>>();
  const textsOf = (iri: string) => {
    let known = texts.get(iri);
    if (!known) texts.set(iri, (known = new Set()));
    return known;
  };
  const owners = new Map<string, string[]>();
  const ownersOf = (node: Quad_Subject): string[] => {
    if (node.termType === "NamedNode") return [node.value];
    if (node.termType !== "BlankNode") return [];
    let found = owners.get(node.value);
    if (!found) {
      // Known before it is worked out: blank nodes can go round.
      owners.set(node.value, []);
      found = store.getQuads(null, null, node).flatMap(({ subject }) => ownersOf(subject));
      owners.set(node.value, found);
    }
    return found;
  };
  for (const { subject, object } of store.readQuads()) {
    if (subject.termType === "NamedNode") textsOf(subject.value);
    if (object.termType !== "Literal") continue;
    for (const owner of ownersOf(subject)) textsOf(owner).add(object.value);
  }
  return new Map(
    [...texts].map(([iri, own]) => [
      iri,
      { texts: [...own], found: [iri, ...own].join("\n").toLowerCase() },
    ]),
  );
}

// The named node shapes that hold a property shape, constraint or rule, or a property of a group.
function holdersOf(store: RdfStore, term: Resource) {
  for (const { predicate, path, kind } of members) {
    for (const { subject, graph } of store.getQuads(null, predicate, term)) {
      if (subject.termType === "NamedNode") return { shape: subject, graph, path, kind };
    }
  }
  return undefined;
}

function groupHolder(
  store: RdfStore,
  group: Term,
  seen = new Set<string>(),
): ReturnType<typeof holdersOf> {
  if (seen.has(group.value)) return undefined;
  seen.add(group.value);
  for (const { subject } of store.getQuads(null, sh("group"), group)) {
    const holder = holdersOf(store, subject as Resource) ?? groupHolder(store, subject, seen);
    if (holder) return holder;
  }
  return undefined;
}

// The word for what a page is of, by its path (paths.ts).
function kindOf(page: string): string {
  const [, perspective, , , tab] = page.split("/");
  if (perspective === "shapes") return "kind-shape";
  if (perspective !== "knowledge") return "kind-resource";
  if (tab === "properties") return "kind-property";
  return tab === "individuals" ? "kind-individual" : "kind-class";
}

// What only has a page on that of its shape.
const parts = new Set<string>(
  [
    sh("PropertyShape"),
    sh("PropertyGroup"),
    sh("SPARQLConstraint"),
    sh("SPARQLRule"),
    sh("TripleRule"),
  ].map(({ value }) => value),
);

// Where a thing has its page: in the graph that says most about it (datasetPages), or that of the shape it is
// part of.
function placeOf(store: RdfStore, term: NamedNode) {
  const types = store.getQuads(term, rdf("type")).map(({ object }) => object as Resource);
  const isShape = types.some((type) => type.equals(sh("NodeShape")));
  if (!isShape) {
    const holder = holdersOf(store, term);
    const { shape, graph, path, kind } = holder ?? groupHolder(store, term) ?? {};
    if (shape && graph && path) {
      const base = subjectPath("managed", "shape", iriToSegment(shape.value, {}));
      const segment = iriToSegment(term.value, {});
      return {
        graph: graph.value,
        page: holder ? `${base}/${path}/${segment}` : `${base}/properties/${GROUP}/${segment}`,
        kind: holder ? kind! : "kind-group",
        shape,
      };
    }
    // One no shape uses is on no page.
    if (types.some(({ value }) => parts.has(value))) return undefined;
  }
  const [place] = datasetPages(store, term.value);
  const item = types.map(itemKindMessage).find(Boolean);
  return place && { ...place, kind: item ?? kindOf(place.page), shape: undefined };
}

// How many are looked at closer, for their label and page: enough for the best to be among them.
const CLOSER = 200;
const LIMIT = 50;

// The search over all graphs of a dataset, in `store` by their names. `graphs`: those that can be opened.
export function datasetIndex(store: RdfStore, graphs: SearchedGraph[], languages: BCP47[]) {
  const things = textsIn(store);
  // A graph is found as a graph, not as a thing in it.
  for (const { iri, file } of graphs) {
    things.delete(iri.value);
    things.delete(file.value);
  }
  const files = new Set(graphs.map(({ file }) => file.value));
  const labelOf = labelsIn(store, languages);
  const places = new Map<string, ReturnType<typeof placeOf>>();
  const place = (term: NamedNode) => {
    if (!places.has(term.value)) places.set(term.value, placeOf(store, term));
    return places.get(term.value);
  };

  return (query: string): DatasetMatch[] => {
    const words = queryWords(query);
    if (words.length === 0) return [];
    const phrase = words.join(" ");

    // First roughly, by any of its texts: a label takes longer to work out, and a dataset has many things.
    const rough: { iri: string; texts: string[]; tier: number }[] = [];
    for (const [iri, { texts, found }] of things) {
      if (!words.every((word) => found.includes(word))) continue;
      const lower = texts.map((text) => text.toLowerCase());
      const tier = lower.some((text) => text.startsWith(phrase))
        ? 0
        : lower.some((text) => words.every((word) => text.includes(word)))
          ? 1
          : 2;
      rough.push({ iri, texts, tier });
    }
    rough.sort((a, b) => a.tier - b.tier);

    const found: (DatasetMatch & { origin: string; text?: string })[] = graphs.map(
      ({ iri, file, name }) => ({
        term: iri,
        label: name,
        kind: "kind-graph",
        graph: file.value,
        origin: "managed",
      }),
    );
    for (const { iri, texts } of rough.slice(0, CLOSER)) {
      const term = factory.namedNode(iri);
      const at = place(term);
      if (!at || !files.has(at.graph)) continue;
      const has = (text: string) => words.every((word) => text.toLowerCase().includes(word));
      found.push({
        term,
        label: labelOf(term),
        kind: at.kind,
        graph: at.graph,
        page: at.page,
        parent: at.shape && labelOf(at.shape),
        origin: "imported",
        // Words can be spread over its texts: then the first that has one.
        text:
          texts.find(has) ??
          texts.find((text) => words.some((word) => text.toLowerCase().includes(word))) ??
          "",
      });
    }
    return searchMatches(
      found,
      query,
      ({ label, term, text }) => ({ label, iri: term.value, text }),
      LIMIT,
    ).map(({ origin: _origin, text, ...match }) => ({
      ...match,
      about: matchingText(match.label, text, query) || undefined,
    }));
  };
}

export const matchKey = ({ term, graph }: DatasetMatch) => `${graph} ${termKey(term)}`;
