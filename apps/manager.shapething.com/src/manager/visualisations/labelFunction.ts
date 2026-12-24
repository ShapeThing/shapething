import type { NamedNode, Term } from "@rdfjs/types";
import { focusNodeLabel, rdf, rdfs, sh, termLabel, type BCP47 } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { factory, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { prefixesOf } from "./queryWithPrefixes.ts";

// st:label(?thing) in a saved query: what the thing is called.
const labelFunction = st("label").value;

// The classes a thing is of, those above them included (rdfs:subClassOf).
function classesOf(store: RdfStore, term: Resource): Term[] {
  const found = new Map<string, Term>();
  for (const { object } of store.getQuads(term, rdf("type"))) found.set(object.value, object);
  for (const cls of found.values()) {
    for (const { object } of store.getQuads(cls, rdfs("subClassOf"))) {
      if (object.termType === "NamedNode") found.set(object.value, object);
    }
  }
  return [...found.values()];
}

// The node shapes for instances of a class: those that target it, and the class when it is one itself.
const shapesOf = (store: RdfStore, cls: Term): Resource[] => [
  ...store.getQuads(null, sh("targetClass"), cls).map(({ subject }) => subject as Resource),
  ...(store.countQuads(cls as NamedNode, rdf("type"), sh("NodeShape"), null) > 0
    ? [cls as NamedNode]
    : []),
];

// The functions a saved query can use over the dataset in `store`, its data and its shapes. A label is
// the shui:LabelRole of the shapes for the thing, as its form and its page have it, else what any term
// is called, in the first of `languages` it has.
export function queryFunctions(store: RdfStore, languages: BCP47[]) {
  const labels = new Map<string, Term>();
  const labelOf = (term: Resource) =>
    focusNodeLabel({
      term,
      nodeShapes: classesOf(store, term).flatMap((cls) => shapesOf(store, cls)),
      shapesGraph: store,
      dataGraph: store,
      languages,
    }) ??
    termLabel({ term, shapesGraph: store, languages }) ??
    term.value;
  return {
    [labelFunction]: async ([term]: Term[]): Promise<Term> => {
      // A text is what it says.
      if (term!.termType !== "NamedNode" && term!.termType !== "BlankNode") {
        return factory.literal(term!.value);
      }
      const key = `${term!.termType} ${term!.value}`;
      let label = labels.get(key);
      if (!label) labels.set(key, (label = factory.literal(labelOf(term as Resource))));
      return label;
    },
  };
}

// Whether a query uses it, which only this app knows: a SPARQL endpoint does not.
export function usesLabelFunction(query: string): boolean {
  const names = Object.entries(prefixesOf(query)).flatMap(([prefix, namespace]) =>
    labelFunction.startsWith(namespace)
      ? [`${prefix}:${labelFunction.slice(namespace.length)}`]
      : [],
  );
  return [`<${labelFunction}>`, ...names].some((name) =>
    query.replace(/\s+\(/g, "(").includes(`${name}(`),
  );
}
