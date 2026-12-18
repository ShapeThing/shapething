import type { NamedNode, Term } from "@rdfjs/types";
import { rdf, sh, shui } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";

const st = (name: string) => factory.namedNode(`http://shapething.com/${name}`);

// A hierarchy the shapes graph describes by the roles of a node shape's property shapes:
// st:ParentRole and st:ChildRole say where an instance of its target classes sits, st:RootRole
// what it is a top of, shui:LabelRole what it is called. Each as a SPARQL property path, the
// paths of one role joined as alternatives. st:FacetRole marks the property shapes the filters
// above the tree are made of.
export type Hierarchy = {
  shape: Resource;
  facets: Resource[];
  classes: NamedNode[];
  // From a node to the one above it: the parent paths, and the child paths read backwards.
  up: string;
  root?: string;
  label?: string;
};

const iri = (term: Term) => `<${term.value.replace(/[<>"{}|^`\\\s]/g, encodeURIComponent)}>`;

function listItems(store: RdfStore, list: Term): Term[] {
  const items: Term[] = [];
  for (let node = list; !node.equals(rdf("nil"));) {
    const first = store.getQuads(node, rdf("first"), null, null)[0];
    const rest = store.getQuads(node, rdf("rest"), null, null)[0];
    if (!first || !rest) break;
    items.push(first.object);
    node = rest.object;
  }
  return items;
}

// A SHACL property path as a SPARQL one.
export function sparqlPath(store: RdfStore, path: Term): string | undefined {
  if (path.termType === "NamedNode") return iri(path);
  if (path.termType !== "BlankNode") return undefined;
  const object = (predicate: NamedNode) => store.getQuads(path, predicate, null, null)[0]?.object;
  const group = (parts: (string | undefined)[], separator: string) =>
    parts.every((part) => part !== undefined) && parts.length > 0
      ? `(${parts.join(separator)})`
      : undefined;
  const inverse = object(sh("inversePath"));
  if (inverse) return wrap("^", sparqlPath(store, inverse));
  const alternative = object(sh("alternativePath"));
  if (alternative) {
    return group(
      listItems(store, alternative).map((item) => sparqlPath(store, item)),
      "|",
    );
  }
  for (const [predicate, modifier] of [
    ["zeroOrMorePath", "*"],
    ["oneOrMorePath", "+"],
    ["zeroOrOnePath", "?"],
  ] as const) {
    const inner = object(sh(predicate));
    if (inner) return wrap("", sparqlPath(store, inner), modifier);
  }
  const first = object(rdf("first"));
  if (first)
    return group(
      listItems(store, path).map((item) => sparqlPath(store, item)),
      "/",
    );
  return undefined;
}

const wrap = (before: string, inner: string | undefined, after = "") =>
  inner === undefined ? undefined : `${before}(${inner})${after}`;

const alternatives = (paths: string[]) => (paths.length ? paths.join("|") : undefined);

// The hierarchies of the shapes graph: one per node shape with a target class and a parent or
// child role.
export function hierarchiesOf(store: RdfStore): Hierarchy[] {
  const byShape = new Map<
    string,
    { shape: Resource; roles: Map<string, string[]>; facets: Resource[] }
  >();
  for (const { subject: property, object: role } of store.getQuads(
    null,
    shui("propertyRole"),
    null,
    null,
  )) {
    if (property.termType !== "NamedNode" && property.termType !== "BlankNode") continue;
    const path = store.getQuads(property, sh("path"), null, null)[0]?.object;
    const sparql = path && sparqlPath(store, path);
    if (!sparql) continue;
    for (const { subject: shape } of store.getQuads(null, sh("property"), property, null)) {
      if (shape.termType !== "NamedNode" && shape.termType !== "BlankNode") continue;
      const key = termKey(shape);
      let entry = byShape.get(key);
      if (!entry) byShape.set(key, (entry = { shape, roles: new Map(), facets: [] }));
      if (role.equals(st("FacetRole"))) entry.facets.push(property);
      const paths = entry.roles.get(role.value) ?? [];
      paths.push(sparql);
      entry.roles.set(role.value, paths);
    }
  }

  const hierarchies: Hierarchy[] = [];
  for (const { shape, roles, facets } of byShape.values()) {
    const paths = (role: NamedNode) => roles.get(role.value) ?? [];
    const up = alternatives([
      ...paths(st("ParentRole")),
      ...paths(st("ChildRole")).map((path) => `^(${path})`),
    ]);
    const classes = store
      .getQuads(shape, sh("targetClass"), null, null)
      .flatMap(({ object }) => (object.termType === "NamedNode" ? [object] : []));
    if (!up || classes.length === 0) continue;
    hierarchies.push({
      shape,
      facets,
      classes,
      up,
      root: alternatives(paths(st("RootRole"))),
      label: alternatives(paths(shui("LabelRole"))),
    });
  }
  return hierarchies;
}

export { iri as sparqlTerm };
