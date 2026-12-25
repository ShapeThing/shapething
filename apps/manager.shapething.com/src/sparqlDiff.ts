import type { Quad, Quad_Object, Quad_Predicate, Quad_Subject, Term } from "@rdfjs/types";
import { DataFactory, Writer } from "n3";

// A save as SPARQL: what has to hold at the endpoint before writing (an ASK), and the update that
// writes the change.
//
// Triples without blank nodes are written as they changed, with DELETE DATA and INSERT DATA.
// Blank nodes can't be named in an update: their labels are only those of our own read. So a
// change that touches one rewrites the blank nodes under the named subject that holds them, the
// sh:property [ … ] of a shape, say, and leaves the rest of the graph alone. When a blank node has
// no single named subject above it, the whole graph is written instead.
export type SparqlSave = { check: string; update: string };

const { quad, variable } = DataFactory;

const isBlank = (term: Term) => term.termType === "BlankNode";
// Identifies a term among the triples, a literal by its value, language and datatype too, a triple
// term by the terms in it.
const termToId = (term: Term): string =>
  term.termType === "Literal"
    ? `"${term.value}"@${term.language}^^${term.datatype.value}`
    : term.termType === "Quad"
      ? `<<${termToId(term.subject)} ${termToId(term.predicate)} ${termToId(term.object)}>>`
      : `${term.termType}:${term.value}`;
// Whether a triple term names a blank node.
const holdsBlank = (term: Term): boolean =>
  term.termType === "Quad" &&
  [term.subject, term.object].some((inner) => isBlank(inner) || holdsBlank(inner));
const tripleKey = (q: Quad) =>
  `${termToId(q.subject)} ${termToId(q.predicate)} ${termToId(q.object)}`;
const triple = (q: Quad) => quad(q.subject, q.predicate, q.object);
const iri = (value: string) => `<${value}>`;

// Deeper blank node chains, long sh:in lists, would make the delete patterns too big.
const MAX_DEPTH = 64;

class Unsupported extends Error {}

// The triples of a graph, indexed for walking the blank nodes.
class Triples {
  readonly bySubject = new Map<string, Quad[]>();
  readonly incoming = new Map<string, Quad[]>();

  constructor(quads: Quad[]) {
    for (const q of quads) {
      push(this.bySubject, termToId(q.subject), q);
      if (isBlank(q.object)) push(this.incoming, termToId(q.object), q);
    }
  }

  // The named subject a blank node hangs under, through blank nodes only.
  owner(blank: Term, seen = new Set<string>()): Quad_Subject {
    const id = termToId(blank);
    if (seen.has(id)) throw new Unsupported("a cycle of blank nodes");
    seen.add(id);
    const parents = this.incoming.get(id) ?? [];
    if (parents.length !== 1) throw new Unsupported(`a blank node with ${parents.length} parents`);
    const parent = parents[0].subject;
    return isBlank(parent) ? this.owner(parent, seen) : parent;
  }

  // The blank nodes under a named subject: the triples that link to them and their own triples,
  // and how deep they go.
  subtree(root: Quad_Subject): { quads: Quad[]; depth: number } {
    const quads: Quad[] = [];
    let depth = 0;
    let level = (this.bySubject.get(termToId(root)) ?? []).filter((q) => isBlank(q.object));
    while (level.length) {
      quads.push(...level);
      depth++;
      if (depth > MAX_DEPTH) throw new Unsupported("blank nodes nested too deep");
      const next: Quad[] = [];
      for (const link of level) {
        const blank = termToId(link.object);
        // Shared blank nodes would be deleted under another subject too.
        if ((this.incoming.get(blank) ?? []).length !== 1) {
          throw new Unsupported("a blank node with more than one parent");
        }
        const own = this.bySubject.get(blank) ?? [];
        quads.push(...own.filter((q) => !isBlank(q.object)));
        next.push(...own.filter((q) => isBlank(q.object)));
      }
      level = next;
    }
    return { quads, depth };
  }
}

function push<T>(map: Map<string, T[]>, key: string, value: T) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const ntriples = (quads: Quad[]) =>
  new Writer({ format: "N-Triples" }).quadsToString(quads.map(triple));

// The quads as a pattern: blank nodes become variables, so it matches the same structure at the
// endpoint whatever its own blank nodes are.
function pattern(quads: Quad[], variables: Map<string, string>) {
  const asVariable = (term: Term): Term => {
    if (term.termType === "Quad" && holdsBlank(term)) {
      return quad(
        asVariable(term.subject) as Quad_Subject,
        term.predicate as Quad_Predicate,
        asVariable(term.object) as Quad_Object,
      ) as Term;
    }
    if (!isBlank(term)) return term;
    const id = termToId(term);
    if (!variables.has(id)) variables.set(id, `b${variables.size}`);
    return variable(variables.get(id)!);
  };
  return ntriples(
    quads.map((q) =>
      quad(asVariable(q.subject) as Quad_Subject, q.predicate, asVariable(q.object) as Quad_Object),
    ),
  );
}

// Deletes every blank node under the subject, down to the given depth: one branch per depth, each
// following only blank nodes, binding the triple to delete to ?s ?p ?o.
function deleteSubtree(graph: string, root: Quad_Subject, depth: number) {
  const subject = iri(root.value);
  const branches = [`VALUES ?s { ${subject} } ?s ?p ?o . FILTER(isBlank(?o))`];
  for (let level = 1; level <= depth; level++) {
    const path: string[] = [];
    const blanks: string[] = [];
    for (let step = 1; step <= level; step++) {
      path.push(`${step === 1 ? subject : `?b${step - 1}`} ?q${step} ?b${step} .`);
      blanks.push(`isBlank(?b${step})`);
    }
    branches.push(
      `${path.join(" ")} FILTER(${blanks.join(" && ")}) ?b${level} ?p ?o . BIND(?b${level} AS ?s)`,
    );
  }
  return `DELETE { GRAPH ${graph} { ?s ?p ?o } }\nWHERE { GRAPH ${graph} {\n  { ${branches.join(" }\n  UNION { ")} }\n} }`;
}

// The graph as it is, then all of it written again: when the change can't be narrowed down. It
// is only written when the graph at the endpoint is still the one that was read.
function rewrite(graph: string, before: Quad[], after: Quad[]): SparqlSave {
  const count = `{ SELECT (COUNT(*) AS ?count) WHERE { GRAPH ${graph} { ?s ?p ?o } } }`;
  return {
    check: `ASK {\n${before.length ? `GRAPH ${graph} {\n${pattern(before, new Map())}}\n` : ""}${count}\nFILTER(?count = ${before.length})\n}`,
    update: `DROP SILENT GRAPH ${graph};\nINSERT DATA { GRAPH ${graph} {\n${ntriples(after)}} }`,
  };
}

// undefined when nothing changed.
export function sparqlSave(
  graphIri: string,
  before: Quad[],
  after: Quad[],
): SparqlSave | undefined {
  const graph = iri(graphIri);
  const beforeKeys = new Set(before.map(tripleKey));
  const afterKeys = new Set(after.map(tripleKey));
  const removed = before.filter((q) => !afterKeys.has(tripleKey(q)));
  const added = after.filter((q) => !beforeKeys.has(tripleKey(q)));
  if (!removed.length && !added.length) return undefined;

  // A new graph: it must still not exist.
  if (!before.length) {
    return {
      check: `ASK { FILTER NOT EXISTS { GRAPH ${graph} { ?s ?p ?o } } }`,
      update: `INSERT DATA { GRAPH ${graph} {\n${ntriples(after)}} }`,
    };
  }

  try {
    const old = new Triples(before);
    const next = new Triples(after);

    // The named subjects whose blank nodes changed.
    const roots = new Map<string, Quad_Subject>();
    const addRoot = (q: Quad, triples: Triples) => {
      if (!isBlank(q.subject) && !isBlank(q.object)) return;
      const root = isBlank(q.subject) ? triples.owner(q.subject) : q.subject;
      roots.set(termToId(root), root);
    };
    for (const q of removed) addRoot(q, old);
    for (const q of added) addRoot(q, next);
    // A triple term may name a blank node that is under another subject, or about to be rewritten.
    const changesBlanks =
      roots.size > 0 || [...removed, ...added].some((q) => holdsBlank(q.object));
    if (changesBlanks && [...before, ...after].some((q) => holdsBlank(q.object))) {
      throw new Unsupported("a triple term with a blank node");
    }

    const checks: string[] = [];
    const updates: string[] = [];
    const inserts: Quad[] = added.filter((q) => !isBlank(q.subject) && !isBlank(q.object));
    const deletes = removed.filter((q) => !isBlank(q.subject) && !isBlank(q.object));
    const variables = new Map<string, string>();

    for (const root of roots.values()) {
      const was = old.subtree(root);
      const is = next.subtree(root);
      if (was.depth) {
        checks.push(pattern(was.quads, variables));
        updates.push(deleteSubtree(graph, root, was.depth));
      }
      inserts.push(...is.quads);
    }

    // What is deleted must still be there.
    if (deletes.length) checks.push(ntriples(deletes));
    if (deletes.length) updates.push(`DELETE DATA { GRAPH ${graph} {\n${ntriples(deletes)}} }`);
    if (inserts.length) updates.push(`INSERT DATA { GRAPH ${graph} {\n${ntriples(inserts)}} }`);

    return {
      check: checks.length ? `ASK { GRAPH ${graph} {\n${checks.join("")}} }` : "ASK {}",
      update: updates.join(";\n"),
    };
  } catch (error) {
    if (error instanceof Unsupported) return rewrite(graph, before, after);
    throw error;
  }
}
