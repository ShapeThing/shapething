import type { Literal, NamedNode, Term } from "@rdfjs/types";
import { bestByLanguage, rdf, rdfs, sh, shui, type BCP47 } from "@shapething/shacl-renderer";
import type { Suggestion, SuggestRequest } from "@shapething/sparql-editor";
import { createContext } from "react";
import type { RdfStore } from "rdf-stores";
import { factory, type Resource } from "../data-model/rdf.ts";
import { rdfListItems } from "../data-model/rdfList.ts";
import { commonLabels, labelsIn, shapesOf } from "./labelFunction.ts";

// What the editor of a saved query completes with, from the host, which has the other graphs.
export type TermSuggestions = {
  // The terms that fit where something is typed, best first. `languages`: those of the labels, most
  // preferred first.
  suggest: (request: SuggestRequest, languages: BCP47[]) => Promise<Suggestion[]>;
  // The prefixes the graphs declare.
  prefixes: () => Promise<Record<string, string>>;
};

export const TermSuggestionsContext = createContext<TermSuggestions | undefined>(undefined);

const MOST = 50;

// A longer text is not picked from a list.
const LONGEST = 80;

const OWL_CLASS = factory.namedNode("http://www.w3.org/2002/07/owl#Class");
const describing: NamedNode[] = [
  "http://www.w3.org/2000/01/rdf-schema#comment",
  "http://www.w3.org/2004/02/skos/core#definition",
  "http://purl.org/dc/terms/description",
].map((iri) => factory.namedNode(iri));

// A term that may fit, with all it is called.
export type Candidate = Suggestion & { names?: string[] };

const localName = (iri: string) => /[^#/]*[#/]?$/.exec(iri)![0];

// How well a name fits what is typed, 0 the best; undefined when it doesn't.
function fit(name: string, typed: string): number | undefined {
  const at = name.toLowerCase().indexOf(typed);
  if (at < 0) return undefined;
  if (at === 0) return 0;
  // The start of a word in it, also in camelCase.
  return /[^\p{L}\p{N}]/u.test(name[at - 1]!) || /\p{Lu}/u.test(name[at]!) ? 1 : 2;
}

// Those that fit what is typed: by how well, then by how much they are used.
export function rank(
  candidates: Iterable<Candidate>,
  { text, namespace, literal }: Pick<SuggestRequest, "text" | "namespace" | "literal">,
): Candidate[] {
  const typed = text.toLowerCase();
  const fits: { candidate: Candidate; score: number }[] = [];
  for (const candidate of candidates) {
    const { term, label, names = [] } = candidate;
    if (literal && term.termType !== "Literal") continue;
    if (
      namespace !== undefined &&
      !(term.termType === "NamedNode" && term.value.startsWith(namespace))
    ) {
      continue;
    }
    const called =
      term.termType === "Literal"
        ? [term.value]
        : [
            namespace === undefined ? localName(term.value) : term.value.slice(namespace.length),
            ...(label ? [label] : []),
            ...names,
            ...(typed.includes(":") ? [term.value] : []),
          ];
    const score = Math.min(...called.map((name) => fit(name, typed) ?? Infinity));
    if (score !== Infinity) fits.push({ candidate, score });
  }
  return fits
    .sort(
      (a, b) =>
        a.score - b.score ||
        (b.candidate.count ?? 0) - (a.candidate.count ?? 0) ||
        (a.candidate.label ?? a.candidate.term.value).localeCompare(
          b.candidate.label ?? b.candidate.term.value,
        ),
    )
    .slice(0, MOST)
    .map(({ candidate }) => candidate);
}

const isTerm = (term: Term): term is NamedNode | Literal =>
  term.termType === "NamedNode" || (term.termType === "Literal" && term.value.length <= LONGEST);

// Suggestions from the graphs of a dataset, read into one store: what the data has, and what its shapes
// and ontologies say it can have.
export function suggestFrom(store: RdfStore) {
  const labelPaths = [
    ...new Map(
      [
        ...commonLabels,
        // What the shapes say a thing is called by.
        ...store
          .getQuads(null, shui("propertyRole"), shui("LabelRole"))
          .flatMap(({ subject }) => store.getQuads(subject, sh("path")))
          .map(({ object }) => object)
          .filter((path): path is NamedNode => path.termType === "NamedNode"),
      ].map((path) => [path.value, path]),
    ).values(),
  ];
  const named = new Map<string, string[]>();
  // All a thing is called, in any language.
  const namesOf = (term: NamedNode) => {
    let names = named.get(term.value);
    if (!names) {
      names = labelPaths
        .flatMap((path) => store.getQuads(term, path))
        .filter(({ object }) => object.termType === "Literal")
        .map(({ object }) => object.value);
      named.set(term.value, names);
    }
    return names;
  };

  const inGraphs = (graphs: string[] | undefined) =>
    graphs ? graphs.map((graph) => factory.namedNode(graph)) : [null];

  // The things it can be about, by what the query says of it; undefined when it says nothing.
  function thingsOf(
    { iri, types, properties, objectOf }: SuggestRequest["about"],
    graphs: (NamedNode | null)[],
  ): Term[] | undefined {
    if (iri) return [factory.namedNode(iri)];
    const sets = [
      ...types.map((type) =>
        graphs.flatMap((graph) =>
          store.getQuads(null, rdf("type"), factory.namedNode(type), graph).map((q) => q.subject),
        ),
      ),
      ...objectOf.map((property) =>
        graphs.flatMap((graph) =>
          store.getQuads(null, factory.namedNode(property), null, graph).map((q) => q.object),
        ),
      ),
      ...properties.map((property) =>
        graphs.flatMap((graph) =>
          store.getQuads(null, factory.namedNode(property), null, graph).map((q) => q.subject),
        ),
      ),
    ].map((terms) => new Map(terms.map((term) => [`${term.termType} ${term.value}`, term])));
    const [smallest, ...others] = sets.sort((a, b) => a.size - b.size);
    if (!smallest) return undefined;
    return [...smallest]
      .filter(([key]) => others.every((set) => set.has(key)))
      .map(([, term]) => term);
  }

  // How often each term is there, once for each thing.
  function counted(found: Iterable<[of: Term, term: Term]>): Map<string, Candidate> {
    const counts = new Map<string, { term: NamedNode | Literal; of: Set<string> }>();
    for (const [of, term] of found) {
      if (!isTerm(term)) continue;
      const key =
        term.termType === "Literal"
          ? `"${term.value}"${term.language}^${term.datatype.value}`
          : term.value;
      const entry = counts.get(key);
      if (entry) entry.of.add(of.value);
      else counts.set(key, { term, of: new Set([of.value]) });
    }
    return new Map([...counts].map(([key, { term, of }]) => [key, { term, count: of.size }]));
  }

  const add = (candidates: Map<string, Candidate>, term: Term, more?: Partial<Candidate>) => {
    if (!isTerm(term)) return;
    const key =
      term.termType === "Literal"
        ? `"${term.value}"${term.language}^${term.datatype.value}`
        : term.value;
    candidates.set(key, { term, ...candidates.get(key), ...more });
  };

  // The property shapes for the things of these classes, or for all.
  const propertyShapes = (types: string[]): Resource[] =>
    types
      .flatMap((type) => shapesOf(store, factory.namedNode(type)))
      .flatMap((shape) => store.getQuads(shape, sh("property")))
      .map(({ object }) => object as Resource);

  const classes = (candidates: Map<string, Candidate>) => {
    for (const type of [OWL_CLASS, rdfs("Class")]) {
      for (const { subject } of store.getQuads(null, rdf("type"), type)) add(candidates, subject);
    }
    for (const { object } of store.getQuads(null, sh("targetClass"))) add(candidates, object);
    return candidates;
  };

  // Every property, as counting them takes a while: once for each choice of graphs.
  const everyProperty = new Map<string, Map<string, Candidate>>();

  function candidatesFor(request: SuggestRequest, languages: BCP47[]): Iterable<Candidate> {
    const { position, about, predicate } = request;
    const graphs = inGraphs(request.graphs);
    const things = thingsOf(about, graphs);
    const said = (subjects: (Term | null)[], property: NamedNode | null) =>
      subjects.flatMap((subject) =>
        subject?.termType === "Literal"
          ? []
          : graphs.flatMap((graph) => store.getQuads(subject, property, null, graph)),
      );

    if (position === "predicate") {
      const key = request.graphs?.join(" ") ?? "";
      const known = things ? undefined : everyProperty.get(key);
      const found =
        known ??
        counted(
          said(things ?? [null], null).map((quad) => [quad.subject, quad.predicate] as const),
        );
      if (!things) everyProperty.set(key, found);
      const candidates = new Map(found);
      for (const shape of propertyShapes(about.types)) {
        const path = store.getQuads(shape, sh("path"))[0]?.object;
        if (path?.termType !== "NamedNode") continue;
        const best = (property: NamedNode) =>
          bestByLanguage(
            store.getQuads(shape, property).map(({ object }) => object),
            languages,
          )?.value;
        const label = best(sh("name"));
        const description = best(sh("description"));
        add(candidates, path, { ...(label && { label }), ...(description && { description }) });
      }
      return candidates.values();
    }

    if (position === "value" && predicate) {
      const found = counted(
        said(things ?? [null], factory.namedNode(predicate)).map(
          (quad) => [quad.subject, quad.object] as const,
        ),
      );
      if (predicate === rdf("type").value) return classes(found).values();
      for (const shape of propertyShapes(about.types)) {
        if (store.getQuads(shape, sh("path"))[0]?.object.value !== predicate) continue;
        for (const { object } of store.getQuads(shape, sh("in"))) {
          for (const item of rdfListItems(store, object)) add(found, item);
        }
        for (const { object: type } of store.getQuads(shape, sh("class"))) {
          for (const { subject } of store.getQuads(null, rdf("type"), type)) add(found, subject);
        }
      }
      return found.values();
    }

    // Any thing: those with a type, the others are only mentioned.
    const subjects =
      things ??
      graphs.flatMap((graph) =>
        store.getQuads(null, rdf("type"), null, graph).map(({ subject }) => subject),
      );
    const candidates = new Map<string, Candidate>();
    for (const subject of subjects) if (subject.termType === "NamedNode") add(candidates, subject);
    return candidates.values();
  }

  return (request: SuggestRequest, languages: BCP47[]): Suggestion[] => {
    const labelOf = labelsIn(store, languages);
    const withNames = function* () {
      for (const candidate of candidatesFor(request, languages)) {
        yield candidate.term.termType === "NamedNode"
          ? { ...candidate, names: namesOf(candidate.term) }
          : candidate;
      }
    };
    return rank(withNames(), request).map(({ term, label, description, count }) => {
      if (term.termType === "Literal") return { term, count };
      const about =
        description ??
        describing
          .map((path) =>
            bestByLanguage(
              store.getQuads(term, path).map(({ object }) => object),
              languages,
            ),
          )
          .find(Boolean)?.value;
      return { term, label: label ?? labelOf(term), description: about, count };
    });
  };
}
