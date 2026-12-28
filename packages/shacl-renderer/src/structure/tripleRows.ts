import type { NamedNode, Quad, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { rdf } from "@/helpers/namespaces.ts";
import { prefixedIri } from "@/helpers/prefixedIri.ts";
import { termKey } from "@/helpers/termKey.ts";
import { effectiveLabelPredicates } from "@/resolution/label.ts";

export type TripleScope = {
  // Only the triples of this named graph and the default one (Environment.namedGraph).
  namedGraph?: NamedNode;
  // Without one: every triple but the ones owl:imports added.
  importedDataGraph?: RdfStore;
};

const collator = new Intl.Collator("en", { numeric: true });
const isType = (predicate: Term) => predicate.equals(rdf("type"));

// A subject's triples together, named subjects before blank nodes; its types first.
function compareTriples(a: Quad, b: Quad): number {
  return (
    Number(a.subject.termType === "BlankNode") - Number(b.subject.termType === "BlankNode") ||
    collator.compare(termKey(a.subject), termKey(b.subject)) ||
    Number(isType(b.predicate)) - Number(isType(a.predicate)) ||
    collator.compare(a.predicate.value, b.predicate.value) ||
    collator.compare(termKey(a.object), termKey(b.object))
  );
}

/** Every triple of `dataGraph` in `scope`, once each, in the order triples mode shows them. */
export function tripleRows(
  dataGraph: RdfStore,
  { namedGraph, importedDataGraph }: TripleScope,
): Quad[] {
  const rows = new Map<string, Quad>();
  for (const quad of dataGraph.getQuads()) {
    const { subject, predicate, object, graph } = quad;
    const isShown = namedGraph
      ? graph.equals(namedGraph) || graph.termType === "DefaultGraph"
      : !importedDataGraph?.countQuads(subject, predicate, object, graph);
    if (!isShown) continue;
    // The same triple in two graphs is one row.
    rows.set(tripleKey(quad), quad);
  }
  return [...rows.values()].sort(compareTriples);
}

export const tripleKey = ({ subject, predicate, object }: Quad): string =>
  [subject, predicate, object].map(termKey).join(" ");

/** A term as text: what a triple is found by, and what a cell shows when no viewer fits. */
export function termText(term: Term, sourcePrefixes?: Record<string, string>): string {
  if (term.termType === "NamedNode") return prefixedIri(term, sourcePrefixes) ?? term.value;
  if (term.termType === "BlankNode") return `_:${term.value}`;
  if (term.termType === "Quad") {
    const terms = [term.subject, term.predicate, term.object];
    return `<<( ${terms.map((part) => termText(part, sourcePrefixes)).join(" ")} )>>`;
  }
  return term.value;
}

/** What a row is searched in, in lower case: `shown` is what it shows, `full` its terms in full. */
export type SearchText = { shown: string; full: string };

/**
 * Whether every word is somewhere in what the row shows, also inside a word. The IRIs its prefixes
 * stand for only count for a word with a slash: "term" would find all that is in purl.org/dc/terms/.
 */
export const matchesSearch = ({ shown, full }: SearchText, words: string): boolean =>
  words
    .split(" ")
    .every((word) => shown.includes(word) || (word.includes("/") && full.includes(word)));

/**
 * The text each of `rows` is searched in: its terms, prefixed, and the labels of the resource it
 * points at, which its cell shows with the IRI.
 */
export function searchTexts(
  rows: Quad[],
  shapesGraph: RdfStore,
  dataGraph: RdfStore,
  sourcePrefixes?: Record<string, string>,
): SearchText[] {
  const labelPredicates = effectiveLabelPredicates(shapesGraph, "term").flatMap((path) =>
    path.type === "predicate" ? [path.predicate] : [],
  );
  const texts = new Map<string, string>();
  const textOf = (term: Term, withLabels: boolean): string => {
    const key = `${withLabels} ${termKey(term)}`;
    let text = texts.get(key);
    if (text === undefined) {
      const labels =
        withLabels && (term.termType === "NamedNode" || term.termType === "BlankNode")
          ? labelPredicates.flatMap((predicate) =>
              dataGraph.getQuads(term, predicate).map((quad) => quad.object.value),
            )
          : [];
      text = [termText(term, sourcePrefixes), ...labels].join(" ").toLowerCase();
      texts.set(key, text);
    }
    return text;
  };
  return rows.map(({ subject, predicate, object }) => ({
    shown: `${textOf(subject, false)} ${textOf(predicate, false)} ${textOf(object, true)}`,
    full: `${subject.value} ${predicate.value} ${object.value}`.toLowerCase(),
  }));
}

/** A triple with an identity of its own: an edit makes it another triple in the same row. */
export type TripleRow = {
  id: number;
  triple: Quad;
  // What was searched for when the row was added or edited: it stays while that is, though it may no
  // longer match.
  changedDuring?: string;
};

/**
 * `previous` with the changes that make it `triples`, so a row stays where it is while it is
 * edited: a triple that is gone and a new one with its subject and predicate are the same row. Any
 * other new triple comes after its subject's others; a new subject comes first.
 */
export function reconcileRows(previous: TripleRow[], triples: Quad[], search: string): TripleRow[] {
  const added = new Map(triples.map((triple) => [tripleKey(triple), triple]));
  const kept = previous.map((row) => ({ row, isGone: !added.delete(tripleKey(row.triple)) }));
  let nextId = previous.reduce((highest, { id }) => Math.max(highest, id), -1) + 1;
  // At first there is nothing to keep: the triples in their own order.
  if (previous.length === 0) return triples.map((triple) => ({ id: nextId++, triple }));

  const rows: TripleRow[] = [];
  for (const { row, isGone } of kept) {
    if (!isGone) {
      rows.push(row);
      continue;
    }
    for (const [key, triple] of added) {
      if (!triple.subject.equals(row.triple.subject)) continue;
      if (!triple.predicate.equals(row.triple.predicate)) continue;
      added.delete(key);
      rows.push({ id: row.id, triple, changedDuring: search });
      break;
    }
  }
  const first: TripleRow[] = [];
  for (const triple of added.values()) {
    const row = { id: nextId++, triple, changedDuring: search };
    const isSame = (other: TripleRow) => other.triple.subject.equals(triple.subject);
    const last = rows.findLastIndex(isSame);
    if (last >= 0) rows.splice(last + 1, 0, row);
    else first.splice(first.findLastIndex(isSame) + 1 || first.length, 0, row);
  }
  return [...first, ...rows];
}
