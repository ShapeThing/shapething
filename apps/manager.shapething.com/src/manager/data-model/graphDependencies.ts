import type { NamedNode, Quad, Term } from "@rdfjs/types";
import { owl, rdf, sh, shui, wellKnownPrefixes } from "@shapething/shacl-renderer";
import { declaredNames, type DatasetGraph } from "./graphRoles.ts";
import { termKey } from "./rdf.ts";
import { sparqlIris } from "./sparqlIris.ts";

// How one graph of a dataset depends on another.
export type GraphDependency = {
  from: NamedNode;
  // A graph of the dataset by its own name, or what is imported from elsewhere by its IRI.
  to: NamedNode;
  // `from` names it with owl:imports.
  imports: boolean;
  // `from` names it with sh:shapesGraph or sh:dataGraph.
  shapes: boolean;
  // How many things described in `to` the triples of `from` are about or point to, imported or not:
  // a class its resources are an instance of, a chef a recipe is by. Also in its SPARQL queries. Not those `from` describes too.
  terms: number;
};

// The prefix of the namespace a graph is about: the one its IRI is, with or without the # or / at the
// end. The first of `prefixes` that has one decides.
export function graphPrefix(
  graph: NamedNode,
  ...prefixes: Record<string, string>[]
): { prefix: string; namespace: string } | undefined {
  const bare = (iri: string) => iri.replace(/[#/]$/, "");
  for (const declared of prefixes) {
    // Not the empty prefix, which each file has its own of.
    const found = Object.entries(declared).find(
      ([prefix, namespace]) => prefix && bare(namespace) === bare(graph.value),
    );
    if (found) return { prefix: found[0], namespace: found[1] };
  }
  return undefined;
}

// Whether `from` has `to` through its imports: named by itself, or by a graph it has.
export function importsReach(
  dependencies: GraphDependency[],
): (from: NamedNode, to: NamedNode) => boolean {
  const direct = new Map<string, string[]>();
  for (const { from, to, imports } of dependencies) {
    if (imports) direct.set(from.value, [...(direct.get(from.value) ?? []), to.value]);
  }
  return (from, to) => {
    // Grows while it is walked; imports may go round.
    const reached = new Set(direct.get(from.value));
    for (const graph of reached) for (const next of direct.get(graph) ?? []) reached.add(next);
    return reached.has(to.value);
  };
}

// The predicates whose value is a SPARQL query, or part of one.
const queryPredicates = new Set(
  [
    ...["select", "ask", "construct", "update", "sparqlExpr"].map((name) => sh(name)),
    shui("searchQuery"),
  ].map(({ value }) => value),
);
export const isQueryPredicate = ({ value }: Term): boolean => queryPredicates.has(value);

// The prefixes each query of a graph is written with, by the node it is on: what the node its
// sh:prefixes names declares (sh:declare), and the graphs that one imports.
function queryPrefixes(graphs: DatasetGraph[]): (query: Quad["subject"]) => Record<string, string> {
  // node → predicate → objects, of only the predicates needed.
  const read = new Map<string, Quad["object"][]>();
  const key = (node: Quad["object"] | Quad["subject"], predicate: NamedNode) =>
    `${predicate.value} ${termKey(node)}`;
  const names = ["prefixes", "declare", "prefix", "namespace"].map((name) => sh(name));
  const needed = new Set([owl("imports"), ...names].map(({ value }) => value));
  for (const { quads } of graphs) {
    for (const { subject, predicate, object } of quads) {
      if (!needed.has(predicate.value)) continue;
      const at = key(subject, predicate as NamedNode);
      const objects = read.get(at);
      if (objects) objects.push(object);
      else read.set(at, [object]);
    }
  }
  const objects = (node: Quad["object"] | Quad["subject"], predicate: NamedNode) =>
    read.get(key(node, predicate)) ?? [];
  return (query) => {
    const prefixes: Record<string, string> = {};
    const seen = new Set<string>();
    const nodes = [...objects(query, sh("prefixes"))];
    // Grows while it is walked; imports may go round.
    for (const node of nodes) {
      if (seen.has(termKey(node))) continue;
      seen.add(termKey(node));
      for (const declaration of objects(node, sh("declare"))) {
        const [prefix] = objects(declaration, sh("prefix"));
        const [namespace] = objects(declaration, sh("namespace"));
        // The nearest declaration counts.
        if (prefix && namespace) prefixes[prefix.value] ??= namespace.value;
      }
      nodes.push(...objects(node, owl("imports")));
    }
    return { ...wellKnownPrefixes, ...prefixes };
  };
}

// The dependencies between the graphs of a dataset, one per pair and direction: declared by the graph
// itself (owl:imports, sh:shapesGraph, sh:dataGraph), or found in its triples. A thing is described
// where it has an rdf:type.
export function graphDependencies(graphs: DatasetGraph[]): GraphDependency[] {
  const names = graphs.map(({ quads }) => declaredNames(quads));
  const byName = new Map<string, NamedNode>();
  for (const { file } of graphs) byName.set(file.value, file);
  graphs.forEach(({ file }, index) => {
    for (const name of names[index]!) byName.set(name.value, file);
  });

  // The graphs that describe a thing, by its IRI. A graph is not a thing in it.
  const describedIn = new Map<string, Set<NamedNode>>();
  for (const { file, quads } of graphs) {
    for (const { subject, predicate } of quads) {
      if (subject.termType !== "NamedNode" || !predicate.equals(rdf("type"))) continue;
      if (byName.has(subject.value)) continue;
      const files = describedIn.get(subject.value);
      if (files) files.add(file);
      else describedIn.set(subject.value, new Set([file]));
    }
  }

  const prefixesOf = queryPrefixes(graphs);
  return graphs.flatMap(({ file, quads }, index) => {
    const found = new Map<string, GraphDependency>();
    const dependency = (to: NamedNode) => {
      let known = found.get(to.value);
      if (!known) {
        known = { from: file, to, imports: false, shapes: false, terms: 0 };
        found.set(to.value, known);
      }
      return known;
    };
    const own = new Set([file.value, ...names[index]!.map(({ value }) => value)]);
    const seen = new Set<string>();
    const refer = (iri: string) => {
      if (seen.has(iri)) return;
      seen.add(iri);
      const files = describedIn.get(iri);
      if (!files || files.has(file)) return;
      for (const other of files) dependency(other).terms++;
    };
    for (const { subject, predicate, object } of quads) {
      if (own.has(subject.value) && object.termType === "NamedNode") {
        const other = byName.get(object.value);
        if (other?.equals(file)) continue;
        if (predicate.equals(owl("imports"))) dependency(other ?? object).imports = true;
        else if (
          other &&
          [sh("shapesGraph"), sh("dataGraph")].some((link) => predicate.equals(link))
        )
          dependency(other).shapes = true;
      }
      for (const term of [subject, predicate, object]) {
        if (term.termType === "NamedNode") refer(term.value);
      }
      if (object.termType === "Literal" && queryPredicates.has(predicate.value)) {
        for (const iri of sparqlIris(object.value, prefixesOf(subject))) refer(iri);
      }
    }
    return [...found.values()];
  });
}
