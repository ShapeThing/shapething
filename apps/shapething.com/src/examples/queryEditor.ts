import { QueryEngine } from "@comunica/query-sparql-rdfjs";
import type { Literal, NamedNode, Quad, Stream, Term } from "@rdfjs/types";
import type { Suggest, Suggestion } from "@shapething/sparql-editor";
import { baseUri, getExampleStore, storeVersion } from "./exampleStore";

const engine = new QueryEngine();

export const knownPrefixes = {
  schema: "http://schema.org/",
  ex: "http://example.org/",
  rdf: "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
  rdfs: "http://www.w3.org/2000/01/rdf-schema#",
};
const type = `${knownPrefixes.rdf}type`;
const names = [`${knownPrefixes.schema}name`, `${knownPrefixes.rdfs}label`];

const readAll = (stream: Stream<Quad>): Promise<Quad[]> =>
  new Promise((resolve, reject) => {
    const quads: Quad[] = [];
    stream.on("data", (quad: Quad) => quads.push(quad));
    stream.on("end", () => resolve(quads));
    stream.on("error", reject);
  });

type Data = { quads: Quad[]; labels: Map<string, string>; types: Map<string, Set<string>> };
let data: { version: number; read: Promise<Data> } | undefined;

// The example data is small enough to keep all of it at hand, read again after a change.
const getData = () => {
  if (data?.version !== storeVersion) {
    const read = readAll(getExampleStore().source.match()).then((quads) => {
      const labels = new Map<string, string>();
      const types = new Map<string, Set<string>>();
      for (const { subject, predicate, object } of quads) {
        if (names.includes(predicate.value) && (object as Literal).language === "en")
          labels.set(subject.value, object.value);
        if (predicate.value === type)
          types.set(subject.value, (types.get(subject.value) ?? new Set()).add(object.value));
      }
      return { quads, labels, types };
    });
    data = { version: storeVersion, read };
  }
  return data.read;
};

const localName = (iri: string) => iri.split(/[#/]/).at(-1)!;

/**
 * Suggests the terms of the example data that fit where something is typed, the most used first.
 */
export const suggest: Suggest = async (request) => {
  const { position, text, namespace, literal, about, predicate, graphs } = request;
  const { quads, labels, types } = await getData();

  const isAbout = ({ subject }: Quad) =>
    (!about.iri || subject.value === about.iri) &&
    about.types.every((iri) => types.get(subject.value)?.has(iri));

  const termOf = (quad: Quad): Term | undefined => {
    if (position === "graph") return quad.graph;
    if (!isAbout(quad)) return undefined;
    if (position === "subject") return quad.subject;
    if (position === "predicate") return quad.predicate;
    return !predicate || quad.predicate.value === predicate ? quad.object : undefined;
  };

  const found = new Map<string, Suggestion & { count: number }>();
  for (const quad of quads) {
    if (graphs && position !== "graph" && !graphs.includes(quad.graph.value)) continue;
    const term = termOf(quad);
    if (term?.termType !== "NamedNode" && term?.termType !== "Literal") continue;
    // The editor has "a" for it.
    if (position === "predicate" && term.value === type) continue;
    if (literal && term.termType !== "Literal") continue;
    if (namespace && (term.termType === "Literal" || !term.value.startsWith(namespace))) continue;

    const label = term.termType === "NamedNode" ? labels.get(term.value) : undefined;
    const name = term.termType === "NamedNode" ? localName(term.value) : term.value;
    if (!`${name} ${label ?? ""}`.toLowerCase().includes(text.toLowerCase())) continue;

    const key = `${term.termType} ${term.value} ${term.termType === "Literal" ? term.language : ""}`;
    const suggestion = found.get(key);
    if (suggestion) suggestion.count++;
    else found.set(key, { term: term as NamedNode | Literal, label, count: 1 });
  }
  return [...found.values()].sort((a, b) => b.count - a.count).slice(0, 50);
};

export type Results = { label: string; variables: string[]; rows: string[][] };

const toText = (term: Term | undefined) =>
  term?.termType === "NamedNode" ? term.value.replace(baseUri.toString(), "") : (term?.value ?? "");

export const runQuery = async (query: string): Promise<Results> => {
  const { source, label } = getExampleStore();
  const result = await engine.query(query, { sources: [source], unionDefaultGraph: true });
  if (result.resultType !== "bindings") throw new Error("Only SELECT queries are shown here.");
  const variables = (await result.metadata()).variables.map((variable) => variable.value);
  const bindings = await (await result.execute()).toArray();
  return {
    label,
    variables,
    rows: bindings.map((binding) => variables.map((name) => toText(binding.get(name)))),
  };
};
