import type { BlankNode, Literal, Quad, Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import { rdf, xsd } from "@shapething/shacl-renderer";
import { termKey } from "./rdf.ts";

// Values of one predicate stay on its line while together they are this short.
const INLINE = 60;
const pad = (depth: number) => " ".repeat(depth * 4);

// A local name a prefixed name can hold as it is (PN_LOCAL, without escapes).
const LOCAL_NAME = /^(?:[\p{L}\p{N}_]|[\p{L}\p{N}_][\p{L}\p{N}_.-]*[\p{L}\p{N}_-])?$/u;

const escape = (value: string) =>
  value
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("\n", "\\n")
    .replaceAll("\r", "\\r")
    .replaceAll("\t", "\\t");

// Readable Turtle for the quads, their graphs left out. Each subject is followed by its predicates
// on their own lines; a predicate's values share its line while short, and go one per line
// otherwise. A blank node that only one quad points to is written in place, as [ ... ] or, for an
// RDF list, as ( ... ). Only the prefixes in use are declared.
export function toTurtle(quads: Quad[], prefixes: Record<string, string>): string {
  const used = usedPrefixes(quads, prefixes);
  const bySubject = new Map<string, Quad[]>();
  const references = new Map<string, number>();
  for (const quad of quads) {
    const key = termKey(quad.subject);
    bySubject.set(key, [...(bySubject.get(key) ?? []), quad]);
    if (quad.object.termType === "BlankNode") {
      const object = termKey(quad.object);
      references.set(object, (references.get(object) ?? 0) + 1);
    }
  }
  const inline = (term: Term): term is BlankNode =>
    term.termType === "BlankNode" && references.get(termKey(term)) === 1;

  // The items of an RDF list starting at `head`, when every cell is only an rdf:first and rdf:rest
  // and inlined itself.
  const listItems = (head: BlankNode): Quad_Object[] | undefined => {
    const items: Quad_Object[] = [];
    let cell: Term = head;
    const seen = new Set<string>();
    while (!cell.equals(rdf("nil"))) {
      if (!inline(cell) || seen.has(termKey(cell))) return undefined;
      seen.add(termKey(cell));
      const own: Quad[] = bySubject.get(termKey(cell)) ?? [];
      const first = own.filter((quad) => quad.predicate.equals(rdf("first")));
      const rest = own.filter((quad) => quad.predicate.equals(rdf("rest")));
      if (own.length !== 2 || first.length !== 1 || rest.length !== 1) return undefined;
      items.push(first[0].object);
      cell = rest[0].object as Term;
    }
    return items;
  };

  const iri = (value: string) => {
    let best: [string, string] | undefined;
    for (const [prefix, namespace] of Object.entries(used)) {
      if (!value.startsWith(namespace) || !LOCAL_NAME.test(value.slice(namespace.length))) continue;
      if (!best || namespace.length > best[1].length) best = [prefix, namespace];
    }
    return best ? `${best[0]}:${value.slice(best[1].length)}` : `<${value}>`;
  };

  const literal = ({ value, language, datatype }: Literal) => {
    if (language) return `"${escape(value)}"@${language}`;
    if (datatype.equals(xsd("integer")) && /^[+-]?\d+$/.test(value)) return value;
    if (datatype.equals(xsd("decimal")) && /^[+-]?\d*\.\d+$/.test(value)) return value;
    if (datatype.equals(xsd("boolean")) && /^(true|false)$/.test(value)) return value;
    if (datatype.equals(xsd("string"))) return `"${escape(value)}"`;
    return `"${escape(value)}"^^${iri(datatype.value)}`;
  };

  const plain = (term: Term): string =>
    term.termType === "NamedNode"
      ? iri(term.value)
      : term.termType === "Literal"
        ? literal(term)
        : `_:${term.value.replace(/[^\w-]/g, "_")}`;

  // A blank node in a cycle of inlined nodes is written by its label the second time.
  const writing = new Set<string>();

  // A value at `depth`: what it continues on, its own lines indented one deeper.
  const object = (term: Quad_Object, depth: number): string => {
    if (!inline(term) || writing.has(termKey(term))) return plain(term);
    writing.add(termKey(term));
    const items = listItems(term);
    let written: string;
    if (items) {
      const parts = items.map((item) => object(item, depth + 1));
      written = fits(parts, " ")
        ? `( ${parts.join(" ")} )`
        : `(\n${parts.map((part) => pad(depth + 1) + part).join("\n")}\n${pad(depth)})`;
    } else {
      const own = bySubject.get(termKey(term)) ?? [];
      const lines = predicates(own, depth + 1);
      written =
        own.length === 0
          ? "[]"
          : lines.length === 1 && fits(lines, "")
            ? `[ ${lines[0]} ]`
            : `[\n${lines.map((line) => pad(depth + 1) + line).join(" ;\n")}\n${pad(depth)}]`;
    }
    writing.delete(termKey(term));
    return written;
  };

  // One line (or block) per predicate, rdf:type first as "a", in the order they come otherwise.
  const predicates = (own: Quad[], depth: number): string[] => {
    const groups = new Map<string, Quad[]>();
    for (const quad of own) {
      const key = termKey(quad.predicate);
      groups.set(key, [...(groups.get(key) ?? []), quad]);
    }
    const type = termKey(rdf("type"));
    const ordered = [...groups].sort(([a], [b]) => Number(b === type) - Number(a === type));
    return ordered.map(([key, group]) => {
      const verb = key === type ? "a" : plain(group[0].predicate);
      // On the predicate's line a value's block closes at the line's depth; one per line, deeper.
      const values = group.map((quad) => object(quad.object, depth));
      if (values.length === 1 || fits(values, ", ")) return `${verb} ${values.join(", ")}`;
      const listed = group.map((quad) => object(quad.object, depth + 1));
      return `${verb}\n${listed.map((value) => pad(depth + 1) + value).join(",\n")}`;
    });
  };

  const blocks: string[] = [];
  for (const own of bySubject.values()) {
    const subject: Quad_Subject = own[0].subject;
    if (inline(subject)) continue;
    const lines = predicates(own, 1);
    blocks.push(`${plain(subject)}\n${lines.map((line) => pad(1) + line).join(" ;\n")} .`);
  }

  const header = Object.entries(used)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([prefix, namespace]) => `@prefix ${prefix}: <${namespace}> .`);
  return [...(header.length ? [header.join("\n")] : []), ...blocks].join("\n\n") + "\n";
}

// Whether the parts fit on one line, joined by `separator`.
const fits = (parts: string[], separator: string) =>
  !parts.some((part) => part.includes("\n")) && parts.join(separator).length <= INLINE;

function usedPrefixes(quads: Quad[], prefixes: Record<string, string>): Record<string, string> {
  const iris = new Set<string>();
  for (const quad of quads) {
    for (const term of [quad.subject, quad.predicate, quad.object]) {
      if (term.termType === "NamedNode") iris.add(term.value);
      if (term.termType === "Literal") iris.add(term.datatype.value);
    }
  }
  // One prefix per namespace, the first.
  const namespaces = new Set<string>();
  return Object.fromEntries(
    Object.entries(prefixes).filter(([, namespace]) => {
      if (!namespace || namespaces.has(namespace)) return false;
      if (![...iris].some((iri) => iri.startsWith(namespace))) return false;
      namespaces.add(namespace);
      return true;
    }),
  );
}

// What is said about `term` in `quads`, together with the blank nodes it says that about, and
// theirs: everything a page about it shows.
export function describe(quads: Quad[], term: Quad_Subject): Quad[] {
  const bySubject = new Map<string, Quad[]>();
  for (const quad of quads) {
    const key = termKey(quad.subject);
    bySubject.set(key, [...(bySubject.get(key) ?? []), quad]);
  }
  const result: Quad[] = [];
  const seen = new Set<string>();
  const visit = (subject: Term) => {
    if (seen.has(termKey(subject))) return;
    seen.add(termKey(subject));
    for (const quad of bySubject.get(termKey(subject)) ?? []) {
      result.push(quad);
      if (quad.object.termType === "BlankNode") visit(quad.object);
    }
  };
  visit(term);
  return result;
}
