import type { Literal, NamedNode, Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import {
  localName,
  prefixedIri,
  rdf,
  sh,
  wellKnownPrefixes,
  xsd,
} from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { factory } from "../data-model/rdf.ts";
import type { FacetShape } from "./facetShape.ts";
import { listItems, sparqlPath, st } from "./roles.ts";

// The facets' filter shape (facetShape.ts) as parameters of a URL, one per chosen value:
//
//   inSeason=ing:summer&inSeason=ing:autumn&energy.minInclusive=100^^xsd:decimal&search.pattern=aard
//
// A parameter is named after its facet (facetKeys), followed by the constraint when that is not
// sh:in: the local name of the predicate the facet wrote. A value is a prefixed name or an <IRI>, a
// literal is its text followed by ^^ and its datatype, or ^^@ and its language.

export type Prefixes = Record<string, string>;

// The constraints a facet writes: on the value shape of its property, or on the property itself.
const VALUE_PREDICATES = [
  "in",
  "pattern",
  "flags",
  "minInclusive",
  "maxInclusive",
  "minExclusive",
  "maxExclusive",
].map((name) => sh(name));
const PROPERTY_PREDICATES = [
  sh("not"),
  sh("minCount"),
  sh("maxCount"),
  st("withinArea"),
  st("colorBucket"),
  st("classIn"),
  st("schemeIn"),
];
const LISTS = [sh("in"), sh("not"), st("classIn"), st("schemeIn")];
// Plain text, not terms: what is typed in a text search.
const TEXTS = [sh("pattern"), sh("flags")];
const has = (predicates: NamedNode[], predicate: NamedNode) =>
  predicates.some((each) => each.equals(predicate));
const constraintName = (predicate: NamedNode) => localName(predicate)!;

// The host's own parameters.
const RESERVED = ["dataset", "file"];

// The facets by their parameter: the local name of their path, or for a longer path that of their
// property shape. The text search the manager adds has neither.
function facetKeys({ shapesGraph, nodeShape }: FacetShape): Map<string, Quad_Subject> {
  const keys = new Map<string, Quad_Subject>();
  const properties = shapesGraph
    .getQuads(nodeShape, sh("property"), null, null)
    .map(({ object }) => ({
      property: object as Quad_Subject,
      path: pathOf(shapesGraph, object as Quad_Subject),
    }))
    .sort((a, b) => ((a.path ?? "") < (b.path ?? "") ? -1 : 1));
  const paths = new Set<string>();
  for (const { property, path } of properties) {
    if (path === undefined || paths.has(path)) continue;
    paths.add(path);
    const pathTerm = shapesGraph.getQuads(property, sh("path"), null, null)[0].object;
    const named = [pathTerm, property].find(({ termType }) => termType === "NamedNode");
    // A dot sets the constraint apart.
    const name = ((named && localName(named as NamedNode)) ?? "search").replaceAll(".", "-");
    let key = name;
    for (let n = 2; keys.has(key) || RESERVED.includes(key); n++) key = `${name}-${n}`;
    keys.set(key, property);
  }
  return keys;
}

function pathOf(store: RdfStore, property: Quad_Subject): string | undefined {
  const path = store.getQuads(property, sh("path"), null, null)[0]?.object;
  return path && sparqlPath(store, path);
}

function writeIri(iri: NamedNode, prefixes: Prefixes): string {
  const short = prefixedIri(iri, prefixes);
  return short && readIri(short, prefixes)?.equals(iri) ? short : `<${iri.value}>`;
}

function readIri(text: string, prefixes: Prefixes): NamedNode | undefined {
  if (text.startsWith("<") && text.endsWith(">")) return factory.namedNode(text.slice(1, -1));
  const colon = text.indexOf(":");
  const alias = text.slice(0, colon);
  if (colon === -1) return undefined;
  const base = [prefixes, wellKnownPrefixes as Prefixes].find((each) => Object.hasOwn(each, alias));
  return base && factory.namedNode(base[alias] + text.slice(colon + 1));
}

// Nothing for a blank node: it has no name that means the same in another page load.
function writeTerm(term: Term, prefixes: Prefixes): string | undefined {
  if (term.termType === "NamedNode") return writeIri(term, prefixes);
  if (term.termType !== "Literal") return undefined;
  return `${term.value}^^${term.language ? `@${term.language}` : writeIri(term.datatype, prefixes)}`;
}

function readTerm(text: string, prefixes: Prefixes): NamedNode | Literal | undefined {
  const at = text.lastIndexOf("^^");
  if (at === -1) return readIri(text, prefixes);
  const type = text.slice(at + 2);
  if (type.startsWith("@")) return factory.literal(text.slice(0, at), type.slice(1));
  const datatype = readIri(type, prefixes);
  return datatype && factory.literal(text.slice(0, at), datatype);
}

// The parameters of what is chosen in the facets; none when that is nothing.
export function filterParams(
  filter: RdfStore,
  facetShape: FacetShape,
  prefixes: Prefixes,
): [string, string][] {
  const params: [string, string][] = [];
  for (const [key, property] of facetKeys(facetShape)) {
    const path = pathOf(facetShape.shapesGraph, property);
    const node = filter
      .getQuads(null, sh("property"), null, null)
      .map(({ object }) => object as Quad_Subject)
      .find((candidate) => pathOf(filter, candidate) === path);
    if (!node) continue;
    const object = (subject: Quad_Subject, predicate: NamedNode) =>
      filter.getQuads(subject, predicate, null, null)[0]?.object;
    const valueShape = object(node, sh("qualifiedValueShape")) as Quad_Subject | undefined;
    for (const predicate of [...VALUE_PREDICATES, ...PROPERTY_PREDICATES]) {
      const subject = has(VALUE_PREDICATES, predicate) ? valueShape : node;
      let value = subject && object(subject, predicate);
      // The values left out: those of the shape it negates.
      if (value && predicate.equals(sh("not"))) value = object(value as Quad_Subject, sh("in"));
      if (!value) continue;
      const name = predicate.equals(sh("in")) ? key : `${key}.${constraintName(predicate)}`;
      // A list without members lets nothing through, unlike no list.
      const isEmpty = value.equals(rdf("nil"));
      const values = has(LISTS, predicate) && !isEmpty ? listItems(filter, value) : [value];
      for (const each of values) {
        const text = has(TEXTS, predicate) ? each.value : writeTerm(each, prefixes);
        if (text !== undefined) params.push([name, text]);
      }
    }
  }
  return params;
}

// How many choices the parameters are, as who chose them counts: each value picked from a list, and
// one for a range, a text search or another constraint of a facet, however many parameters it takes.
export function selectionCount(params: [string, string][]): number {
  const lists = LISTS.map(constraintName);
  const choices = params.map(([name, value]) => {
    const [key, constraint] = name.split(".");
    return constraint === undefined || lists.includes(constraint) ? `${name}=${value}` : key;
  });
  return new Set(choices).size;
}

// The filter shape the parameters of a URL stand for, for the facets to open on and the tree to
// filter by. Undefined without a filter; a parameter that says nothing here is left out.
export function filterFromParams(
  params: URLSearchParams,
  facetShape: FacetShape,
  prefixes: Prefixes,
): RdfStore | undefined {
  const store = RdfStore.createDefault();
  const add = (subject: Quad_Subject, predicate: NamedNode, object: Term) =>
    store.addQuad(factory.quad(subject, predicate, object as Quad_Object));
  const addList = (items: Term[]): Quad_Subject => {
    let list: Quad_Subject = rdf("nil");
    for (const item of [...items].reverse()) {
      const cell = factory.blankNode();
      add(cell, rdf("first"), item);
      add(cell, rdf("rest"), list);
      list = cell;
    }
    return list;
  };

  const root = factory.namedNode(`urn:uuid:${crypto.randomUUID()}`);
  for (const [key, property] of facetKeys(facetShape)) {
    const node = factory.blankNode();
    const valueShape = factory.blankNode();
    for (const predicate of [...VALUE_PREDICATES, ...PROPERTY_PREDICATES]) {
      const name = predicate.equals(sh("in")) ? key : `${key}.${constraintName(predicate)}`;
      const values = params
        .getAll(name)
        .map((text) =>
          has(TEXTS, predicate) ? factory.literal(text, xsd("string")) : readTerm(text, prefixes),
        )
        .filter((term) => term !== undefined);
      if (values.length === 0) continue;
      const isEmpty = values[0].equals(rdf("nil"));
      const value = has(LISTS, predicate) && !isEmpty ? addList(values) : values[0];
      if (predicate.equals(sh("not"))) {
        const negated = factory.blankNode();
        add(negated, sh("in"), value);
        add(node, sh("not"), negated);
      } else {
        add(has(VALUE_PREDICATES, predicate) ? valueShape : node, predicate, value);
      }
    }
    if (store.getQuads(valueShape, null, null, null).length > 0) {
      add(node, sh("qualifiedValueShape"), valueShape);
      add(node, sh("qualifiedMinCount"), factory.literal("1", xsd("integer")));
    }
    if (store.getQuads(node, null, null, null).length === 0) continue;
    copyNode(facetShape.shapesGraph, property, sh("path"), store, node);
    add(root, sh("property"), node);
  }
  if (store.size === 0) return undefined;
  add(root, rdf("type"), sh("NodeShape"));
  return store;
}

// Copies the values of one predicate, with the blank nodes they are made of.
function copyNode(
  from: RdfStore,
  subject: Quad_Subject,
  predicate: NamedNode | null,
  to: RdfStore,
  target: Quad_Subject = subject,
) {
  for (const quad of from.getQuads(subject, predicate, null, null)) {
    to.addQuad(factory.quad(target, quad.predicate, quad.object));
    if (quad.object.termType === "BlankNode") copyNode(from, quad.object, null, to);
  }
}

// `search`, the query of a URL, with these filters in place of those it has. The other parameters
// stay as they are.
export function searchWithFilter(
  search: string,
  params: [string, string][],
  facetShape: FacetShape,
): string {
  const keys = facetKeys(facetShape);
  const next = new URLSearchParams(
    [...new URLSearchParams(search)].filter(
      ([name]) => RESERVED.includes(name) || !keys.has(name.split(".")[0]),
    ),
  );
  for (const [name, value] of params) next.append(name, value);
  // Colons and slashes may stand in a query as they are, and read better.
  const query = next.toString().replaceAll("%3A", ":").replaceAll("%2F", "/");
  return query && `?${query}`;
}
