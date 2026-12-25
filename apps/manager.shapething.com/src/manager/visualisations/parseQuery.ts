import type { BlankNode, Literal, NamedNode, Variable } from "@rdfjs/types";
import { xsd } from "@shapething/shacl-renderer";
import { factory } from "../data-model/rdf.ts";

// A query as the parser reads it: a tree of nodes, each with a type. Only what is asked of it here.
type Node = { type?: string; subType?: string; [key: string]: unknown };
export type ParsedQuery = { root: Node; prefixes: Record<string, string> };

// The parser is only loaded once a query is read.
let loading: Promise<{ parse: (query: string) => unknown }> | undefined;

export async function parseQuery(query: string): Promise<ParsedQuery> {
  loading ??= import("@traqula/parser-sparql-1-2").then(({ Parser }) => new Parser());
  const root = (await loading).parse(query) as Node;
  const prefixes: Record<string, string> = {};
  for (const node of nodesOf(root.context)) {
    if (node.type === "contextDef" && node.subType === "prefix") {
      prefixes[node.key as string] = (node.value as Node).value as string;
    }
  }
  return { root, prefixes };
}

// Every node in a part of the tree, itself first.
function* nodesOf(part: unknown): Generator<Node> {
  if (Array.isArray(part)) for (const item of part) yield* nodesOf(item);
  else if (part && typeof part === "object") {
    yield part as Node;
    for (const [key, child] of Object.entries(part)) if (key !== "loc") yield* nodesOf(child);
  }
}

type QueryTerm = NamedNode | BlankNode | Literal | Variable;
export type Template = [QueryTerm, QueryTerm, QueryTerm][];

function termOf(node: Node, prefixes: Record<string, string>): QueryTerm | undefined {
  // A blank node or a list written out: the triples of it are found by themselves.
  if (node.type === "tripleCollection") return termOf(node.identifier as Node, prefixes);
  if (node.type !== "term") return undefined;
  const value = node.value as string;
  switch (node.subType) {
    case "variable":
      return factory.variable!(value);
    case "namedNode":
      return factory.namedNode(
        node.prefix === undefined ? value : (prefixes[node.prefix as string] ?? "") + value,
      );
    case "blankNode":
      return factory.blankNode(node.label as string);
    case "literal": {
      const type = node.langOrIri as Node | string | undefined;
      if (typeof type === "string") return factory.literal(value, type);
      const datatype = type && termOf(type, prefixes);
      return factory.literal(value, datatype ? (datatype as NamedNode) : xsd("string"));
    }
    default:
      return undefined;
  }
}

// The triples a CONSTRUCT query makes: of its template, or of its pattern in the short form.
export function templateOf({ root, prefixes }: ParsedQuery): Template {
  return [...nodesOf(root.template ?? root.where)].flatMap((node) => {
    if (node.type !== "triple") return [];
    const [subject, predicate, object] = [node.subject, node.predicate, node.object].map((term) =>
      termOf(term as Node, prefixes),
    );
    return subject && predicate && object ? [[subject, predicate, object] as Template[number]] : [];
  });
}

// Where the values of a variable come from.
export type Origin = {
  // The predicates it is a value of; the last ones of a path.
  predicates: Set<string>;
  // The variables of the things those are said of, by predicate.
  subjects: Map<string, Set<string>>;
  // The variables an expression makes it of, such as STR(?name).
  made: Set<string>;
  // And the functions it is the result of, by their IRI, with the variable they are given.
  functions: Map<string, string>;
};

// The predicates a path ends with, so the ones its values are of.
function lastPredicates(path: Node, prefixes: Record<string, string>): string[] {
  if (path.type === "term") {
    const term = termOf(path, prefixes);
    return term?.termType === "NamedNode" ? [term.value] : [];
  }
  const items = (path.items ?? []) as Node[];
  // Backwards its values are the things themselves, and what a path leaves out says nothing.
  if (path.subType === "^" || path.subType === "!") return [];
  if (path.subType === "/") return items.slice(-1).flatMap((it) => lastPredicates(it, prefixes));
  return items.flatMap((item) => lastPredicates(item, prefixes));
}

// The origin of every variable in a query, its subqueries included.
export function originsOf({ root, prefixes }: ParsedQuery): Map<string, Origin> {
  const origins = new Map<string, Origin>();
  const originOf = (variable: string) => {
    let origin = origins.get(variable);
    if (!origin) {
      origin = {
        predicates: new Set(),
        subjects: new Map(),
        made: new Set(),
        functions: new Map(),
      };
      origins.set(variable, origin);
    }
    return origin;
  };
  const variableOf = (node: unknown) => {
    const { type, subType, value } = (node ?? {}) as Node;
    return type === "term" && subType === "variable" ? (value as string) : undefined;
  };
  // Not what a CONSTRUCT query makes of them.
  for (const node of nodesOf([root.where, root.variables])) {
    if (node.type === "triple") {
      const object = variableOf(node.object);
      const subject = variableOf(node.subject);
      if (!object) continue;
      const origin = originOf(object);
      for (const predicate of lastPredicates(node.predicate as Node, prefixes)) {
        origin.predicates.add(predicate);
        // Of a longer path the thing the last step is said of has no variable.
        if (!subject || (node.predicate as Node).type !== "term") continue;
        const subjects = origin.subjects.get(predicate) ?? new Set();
        origin.subjects.set(predicate, subjects.add(subject));
      }
    } else if (node.type === "pattern" && node.subType === "bind") {
      const variable = variableOf(node.variable);
      const expression = node.expression as Node;
      // A number of things is not one of them.
      if (!variable || expression.aggregation === "count") continue;
      const origin = originOf(variable);
      if (expression.subType === "functionCall") {
        const name = termOf(expression.function as Node, prefixes);
        const given = variableOf((expression.args as unknown[])[0]);
        if (name && given) origin.functions.set(name.value, given);
      }
      for (const part of nodesOf(expression)) {
        const made = variableOf(part);
        if (made) origin.made.add(made);
      }
    }
  }
  return origins;
}
