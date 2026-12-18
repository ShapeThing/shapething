import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { skos } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import { valueNodeLabel } from "@/resolution/label.ts";
import { rollUpClassCounts, type ClassNode } from "@/structure/classHierarchy.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import type { BCP47 } from "@/types/BCP47.ts";

/**
 * The SPARQL property path from a broader concept scheme to each of its narrower schemes, derived
 * by projecting a skos:broadMatch/skos:narrowMatch declared *between concepts* through those
 * concepts' own skos:inScheme membership - two schemes are related when one holds a concept mapped
 * to a concept in the other:
 *
 *   broader ^skos:inScheme ?broaderConcept
 *   ?broaderConcept (^skos:broadMatch | skos:narrowMatch) ?narrowerConcept
 *   ?narrowerConcept skos:inScheme narrower
 *
 * (^skos:broadMatch from the broader concept finds whatever skos:broadMatch it, i.e. the narrower
 * one; skos:narrowMatch forward from it reads the same relationship stated the other way round.)
 * Wrap in `*` for the "picked scheme or any narrower one" closure a filter wants, or `+` for strict
 * descendants. Shared by facets/filterShape.ts's generated sh:sparql and facets/compileFilter.ts's
 * own pattern, so the two can never drift.
 */
export const schemeNarrowerPath =
  "( ^skos:inScheme / ( ^skos:broadMatch | skos:narrowMatch ) / skos:inScheme )";

type SchemeEdge = { broader: NamedNode; narrower: NamedNode };

/**
 * The direct broader -> narrower relationships between concept schemes, each read off a
 * skos:broadMatch or skos:narrowMatch stated between a concept of the narrower scheme and a concept
 * of the broader one (see schemeNarrowerPath). Every `graphs` is searched - the mapping links
 * normally live in the data graph alongside the concepts, but the shapes graph is searched too, the
 * same "ontology may sit either side" read classHierarchy.ts's buildClassHierarchy does for
 * rdfs:subClassOf. A scheme pinned to both ends of the same mapping, or a symmetric broadMatch and
 * narrowMatch pair, collapses to one edge per direction.
 */
export function schemeNarrowerEdges(graphs: RdfStore[]): SchemeEdge[] {
  const edges = new Map<string, SchemeEdge>();
  const add = (broader: NamedNode, narrower: NamedNode) => {
    if (broader.equals(narrower)) return;
    edges.set(`${broader.value}\u0000${narrower.value}`, { broader, narrower });
  };
  const schemesOf = (concept: Term): NamedNode[] => {
    if (concept.termType === "Literal") return [];
    const seen = new Map<string, NamedNode>();
    for (const graph of graphs) {
      for (const { object } of graph.getQuads(concept as Quad_Subject, skos("inScheme"), null)) {
        if (object.termType === "NamedNode") seen.set(termKey(object), object);
      }
    }
    return [...seen.values()];
  };

  for (const graph of graphs) {
    // ?concept skos:broadMatch ?broader - the subject (narrower) may sit in a narrower scheme than
    // the object (broader).
    for (const { subject, object } of graph.getQuads(null, skos("broadMatch"), null)) {
      for (const narrower of schemesOf(subject)) {
        for (const broader of schemesOf(object)) add(broader, narrower);
      }
    }
    // ?broader skos:narrowMatch ?concept - here the subject is the broad side, the object narrower.
    for (const { subject, object } of graph.getQuads(null, skos("narrowMatch"), null)) {
      for (const broader of schemesOf(subject)) {
        for (const narrower of schemesOf(object)) add(broader, narrower);
      }
    }
  }
  return [...edges.values()];
}

/**
 * The forest st:ConceptSchemeFacet renders: every `schemes` option plus every scheme that appears in
 * a derived broader/narrower edge (so an ancestor the data never tags directly still shows, exactly
 * the way a class taxonomy's untagged root does), each as a ClassNode whose children are its
 * narrower schemes. Roots are the schemes with no broader scheme; a scheme reachable only through a
 * cycle (nothing to root it) is promoted to a root of its own so it still shows. `seen` breaks that
 * cycle, so a node appears once no matter how many broader schemes point at it.
 */
export function buildConceptSchemeForest(
  shape: PropertyUIElement,
  schemes: NamedNode[],
  languages: BCP47[],
): ClassNode[] {
  const graphs = [shape.dataGraph, shape.shapesGraph];
  const edges = schemeNarrowerEdges(graphs);

  const all = new Map<string, NamedNode>();
  for (const scheme of schemes) all.set(termKey(scheme), scheme);
  const childrenOf = new Map<string, NamedNode[]>();
  const hasBroader = new Set<string>();
  for (const { broader, narrower } of edges) {
    all.set(termKey(broader), broader);
    all.set(termKey(narrower), narrower);
    const children = childrenOf.get(termKey(broader)) ?? [];
    children.push(narrower);
    childrenOf.set(termKey(broader), children);
    hasBroader.add(termKey(narrower));
  }

  const seen = new Set<string>();
  const node = (term: NamedNode): ClassNode => {
    seen.add(termKey(term));
    const children = (childrenOf.get(termKey(term)) ?? [])
      .filter((child) => !seen.has(termKey(child)))
      .map(node);
    return {
      term,
      label: valueNodeLabel({ term, propertyShape: shape, languages }).value,
      children,
    };
  };

  const roots: ClassNode[] = [];
  for (const scheme of all.values()) {
    if (hasBroader.has(termKey(scheme)) || seen.has(termKey(scheme))) continue;
    roots.push(node(scheme));
  }
  // Anything still unvisited sits under a cycle with no root - show it (and its subtree) anyway.
  for (const scheme of all.values()) {
    if (!seen.has(termKey(scheme))) roots.push(node(scheme));
  }
  return roots;
}

/**
 * `termKey` of every ancestor of each node in `forest` - what layoutSchemeSelection reads to decide
 * whether a set of picked schemes is one chain (a trail) or several unrelated picks (a comma-set).
 */
export function schemeAncestors(forest: ClassNode[]): Map<string, Set<string>> {
  const ancestors = new Map<string, Set<string>>();
  const visit = (node: ClassNode, above: Set<string>) => {
    ancestors.set(termKey(node.term), above);
    const below = new Set(above).add(termKey(node.term));
    for (const child of node.children) visit(child, below);
  };
  for (const root of forest) visit(root, new Set());
  return ancestors;
}

/**
 * How the picked schemes are shown: as a "trail" (A › B › C) when they form one ancestor ->
 * descendant chain, otherwise as a plain set (A, B, C). A chain keeps insertion order dropped in
 * favor of broad-to-narrow, so a trail always reads from the top of the hierarchy down; a set keeps
 * the caller's own order. One pick is trivially both, and reads better as a trail.
 */
export function layoutSchemeSelection(
  selected: NamedNode[],
  ancestors: Map<string, Set<string>>,
): { trail: boolean; ordered: NamedNode[] } {
  if (selected.length <= 1) return { trail: true, ordered: selected };

  const depth = (term: NamedNode) => ancestors.get(termKey(term))?.size ?? 0;
  const ordered = [...selected].sort((a, b) => depth(a) - depth(b));
  const isAncestor = (a: NamedNode, b: NamedNode) =>
    ancestors.get(termKey(b))?.has(termKey(a)) === true;
  for (let index = 0; index < ordered.length - 1; index++) {
    if (!isAncestor(ordered[index], ordered[index + 1])) return { trail: false, ordered: selected };
  }
  return { trail: true, ordered };
}

/**
 * st:ConceptSchemeFacet's per-scheme counts, rolled up so a broader scheme's count includes every
 * narrower scheme filed under it (structure/classHierarchy.ts's rollUpClassCounts over each root of
 * the scheme forest) - the same hierarchy-aware display SubClassFacet gives its class tree.
 */
export function rollUpSchemeCounts(
  forest: ClassNode[],
  exactCounts: Map<string, number>,
): Map<string, number> {
  const rolledUp = new Map<string, number>();
  for (const root of forest) {
    for (const [key, count] of rollUpClassCounts(root, exactCounts)) rolledUp.set(key, count);
  }
  return rolledUp;
}
