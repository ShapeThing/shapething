import type {
  NamedNode,
  Quad,
  Quad_Object,
  Quad_Predicate,
  Quad_Subject,
  Term,
} from "@rdfjs/types";
import { rdf, sh, xsd } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import type { DataModel } from "./loadDataModel.ts";
import { factory, termKey, type Resource } from "./rdf.ts";
import { replaceStore } from "./storeCache.ts";
import { isDeprecated } from "./deprecated.ts";

const has = (store: RdfStore, quad: Quad) =>
  store.getQuads(quad.subject, quad.predicate, quad.object, quad.graph).length > 0;

const inGraph = (quad: Quad, graph: NamedNode): Quad =>
  factory.quad(quad.subject, quad.predicate, quad.object, graph);

// The data graph an edit form starts from: the data model, plus a new node's starting quads.
export function editDataGraph({ store, dataModelIRI }: DataModel, extra: Quad[] = []): RdfStore {
  if (extra.length === 0) return store;
  const dataGraph = RdfStore.createDefault();
  for (const quad of store.getQuads()) dataGraph.addQuad(quad);
  for (const quad of extra) dataGraph.addQuad(inGraph(quad, dataModelIRI));
  return dataGraph;
}

// Only the data model's own graph is edited; the imports are read-only in the form, and so are
// `extra` quads of its own (in the graph editDataGraph puts them in).
export function importedQuads({ store, dataModelIRI }: DataModel, extra: Quad[] = []): RdfStore {
  const readOnly = RdfStore.createDefault();
  for (const quad of store.getQuads()) {
    if (!quad.graph.equals(dataModelIRI)) readOnly.addQuad(quad);
  }
  for (const quad of extra) readOnly.addQuad(inGraph(quad, dataModelIRI));
  return readOnly;
}

// The data model after an edit form was submitted with `submitted` (SubmitResult.dataGraph). Its
// own graph becomes what was submitted, including the quads the renderer wrote in the default
// graph. A new store, so every query cached for the old one runs again - unless nothing changed.
export function commitEdit(dataModel: DataModel, submitted: RdfStore): DataModel {
  const { store, dataModelIRI } = dataModel;
  const next = RdfStore.createDefault();
  for (const quad of store.getQuads()) {
    if (!quad.graph.equals(dataModelIRI)) next.addQuad(quad);
  }
  for (const quad of submitted.getQuads()) {
    if (quad.graph.equals(dataModelIRI) || quad.graph.termType === "DefaultGraph") {
      next.addQuad(inGraph(quad, dataModelIRI));
    }
  }
  const unchanged =
    next.size === store.size && ownQuads(dataModel).every((quad) => has(next, quad));
  if (unchanged) return dataModel;
  replaceStore(store, next);
  return { ...dataModel, store: next };
}

// The data model with `value` as the one text `term` has for `predicate` in its own graph, or with none
// for an empty one.
export const withLiteral = (
  dataModel: DataModel,
  term: Resource,
  predicate: NamedNode,
  value: string,
): DataModel =>
  withValue(dataModel, term, predicate, value.trim() ? factory.literal(value) : undefined);

// The data model with `value` as the one value `term` has for `predicate` in its own graph, or without
// any.
export function withValue(
  dataModel: DataModel,
  term: Resource,
  predicate: NamedNode,
  value: Quad["object"] | undefined,
): DataModel {
  const own = RdfStore.createDefault();
  for (const quad of ownQuads(dataModel)) {
    if (!(quad.subject.equals(term) && quad.predicate.equals(predicate))) own.addQuad(quad);
  }
  if (value) own.addQuad(factory.quad(term, predicate, value, dataModel.dataModelIRI));
  return commitEdit(dataModel, own);
}

export function ownQuads({ store, dataModelIRI }: DataModel): Quad[] {
  return store.getQuads(null, null, null, dataModelIRI);
}

// What changed in the data model's own graph.
// `prefixes`: what the saved file should declare, over what it already does: the data model's own
// preferred prefix (ownPrefix), so the prefixed names the manager shows are real ones.
export type Changes = { additions: Quad[]; deletions: Quad[]; prefixes: Record<string, string> };

// A snapshot of the data model's own graph, to compare a later data model with.
export function ownGraph(dataModel: DataModel): RdfStore {
  const graph = RdfStore.createDefault();
  for (const quad of ownQuads(dataModel)) graph.addQuad(quad);
  return graph;
}

// The snapshot with the changes applied.
export function withChanges(saved: RdfStore, { additions, deletions }: Changes): RdfStore {
  const next = RdfStore.createDefault();
  for (const quad of saved.getQuads()) next.addQuad(quad);
  for (const quad of deletions) next.removeQuad(quad);
  for (const quad of additions) next.addQuad(quad);
  return next;
}

export function changesSince(saved: RdfStore, dataModel: DataModel): Changes {
  return {
    additions: ownQuads(dataModel).filter((quad) => !has(saved, quad)),
    deletions: saved.getQuads().filter((quad) => !has(dataModel.store, quad)),
    prefixes: ownPrefix(dataModel),
  };
}

// How many things changed: the named ones the changed triples are about. A blank node, such as a line of a
// recipe, belongs to what it is part of; one that is part of nothing counts by itself.
export function countChangedThings(
  saved: RdfStore,
  { store }: DataModel,
  { additions, deletions }: Pick<Changes, "additions" | "deletions">,
): number {
  const things = new Set<string>();
  const visit = (graph: RdfStore, subject: Term, seen: Set<string>) => {
    const key = `${subject.termType} ${subject.value}`;
    if (seen.has(key)) return;
    seen.add(key);
    const holders =
      subject.termType === "BlankNode"
        ? graph.getQuads(null, null, subject).map((quad) => quad.subject)
        : [];
    if (holders.length === 0) things.add(key);
    for (const holder of holders) visit(graph, holder, seen);
  };
  for (const { subject } of additions) visit(store, subject, new Set());
  for (const { subject } of deletions) visit(saved, subject, new Set());
  return things.size;
}

// The namespace of the data model's own terms: its IRI, with a "#" unless it ends in one or "/".
export const ownNamespace = ({ dataModelIRI }: DataModel): string =>
  /[#/]$/.test(dataModelIRI.value) ? dataModelIRI.value : `${dataModelIRI.value}#`;

const preferredPrefix = factory.namedNode("http://purl.org/vocab/vann/preferredNamespacePrefix");

// The prefix the data model asks for its own namespace (its vann:preferredNamespacePrefix), when
// that is one Turtle can declare; empty otherwise.
export function ownPrefix(dataModel: DataModel): Record<string, string> {
  const { store, dataModelIRI } = dataModel;
  const [quad] = store.getQuads(dataModelIRI, preferredPrefix, null, dataModelIRI);
  const alias = quad?.object.value.trim();
  return alias && /^[A-Za-z][\w-]*(?:\.[\w-]+)*$/.test(alias)
    ? { [alias]: ownNamespace(dataModel) }
    : {};
}

// A new node's IRI in the data model's namespace. The form lets the user pick a better one.
export function mintIri(dataModel: DataModel, kind: string): NamedNode {
  return factory.namedNode(`${ownNamespace(dataModel)}${kind}-${crypto.randomUUID().slice(0, 8)}`);
}

const deactivated = sh("deactivated");
const isTrue = (term: Term) =>
  term.termType === "Literal" && (term.value === "true" || term.value === "1");

// Whether a shape, constraint or rule is sh:deactivated. The data model's own graph overrides the
// imports, so a model can switch off, or back on, what it imports.
export function isDeactivated({ store, dataModelIRI }: DataModel, term: Resource): boolean {
  const own = store.getQuads(term, deactivated, null, dataModelIRI);
  const values = own.length > 0 ? own : store.getQuads(term, deactivated);
  return values.some((quad) => isTrue(quad.object));
}

// The data model with `term` (de)activated by a sh:deactivated triple in its own graph. That triple
// is left out when the imports already say the same.
export function setDeactivated(dataModel: DataModel, term: Resource, value: boolean): DataModel {
  const { store, dataModelIRI } = dataModel;
  const own = RdfStore.createDefault();
  for (const quad of ownQuads(dataModel)) {
    if (!(quad.subject.equals(term) && quad.predicate.equals(deactivated))) own.addQuad(quad);
  }
  const imported = store
    .getQuads(term, deactivated)
    .filter((quad) => !quad.graph.equals(dataModelIRI))
    .some((quad) => isTrue(quad.object));
  if (imported !== value) {
    own.addQuad(
      factory.quad(term, deactivated, factory.literal(String(value), xsd("boolean")), dataModelIRI),
    );
  }
  return commitEdit(dataModel, own);
}

// A NavLink's className: "st-deactivated" for a deactivated node, "st-deprecated" for a deprecated
// one, plus the link's own "active".
export const deactivatedClass =
  (dataModel: DataModel, term: Resource) =>
  ({ isActive }: { isActive: boolean }): string =>
    [
      isDeactivated(dataModel, term) && "st-deactivated",
      isDeprecated(dataModel, term) && "st-deprecated",
      isActive && "active",
    ]
      .filter(Boolean)
      .join(" ");

// Where a node was moved to in the graph view (st:graphX, st:graphY): in the data model's own
// graph, an imported node's too. Only the data model's own say: another model's layout is its own.
const graphX = factory.namedNode("http://shapething.com/graphX");
const graphY = factory.namedNode("http://shapething.com/graphY");

export function graphPosition(
  { store, dataModelIRI }: DataModel,
  term: Resource,
): { x: number; y: number } | undefined {
  const coordinate = (predicate: NamedNode) => {
    const value = Number(store.getQuads(term, predicate, null, dataModelIRI)[0]?.object.value);
    return Number.isFinite(value) ? value : undefined;
  };
  const x = coordinate(graphX);
  const y = coordinate(graphY);
  return x === undefined || y === undefined ? undefined : { x, y };
}

// The data model with `term` moved to `position` in the graph view, or without its position.
export function setGraphPosition(
  dataModel: DataModel,
  term: Resource,
  position: { x: number; y: number } | undefined,
): DataModel {
  const { dataModelIRI } = dataModel;
  const own = RdfStore.createDefault();
  for (const quad of ownQuads(dataModel)) {
    if (
      !(
        quad.subject.equals(term) &&
        (quad.predicate.equals(graphX) || quad.predicate.equals(graphY))
      )
    ) {
      own.addQuad(quad);
    }
  }
  if (position) {
    for (const [predicate, value] of [
      [graphX, position.x],
      [graphY, position.y],
    ] as const) {
      own.addQuad(
        factory.quad(
          term,
          predicate,
          factory.literal(String(Math.round(value)), xsd("decimal")),
          dataModelIRI,
        ),
      );
    }
  }
  return commitEdit(dataModel, own);
}

// What the data model's own graph says about an imported node without making it its own: switching
// it off, and where the graph view shows it.
const overrides = [deactivated, graphX, graphY];

// Whether the data model's own graph says anything about `term`, so there is something to delete.
// An override alone doesn't count (see overrides): the term stays imported.
export const isOwn = ({ store, dataModelIRI }: DataModel, term: Resource): boolean =>
  store
    .getQuads(term, null, null, dataModelIRI)
    .some((quad) => !overrides.some((predicate) => quad.predicate.equals(predicate)));

// The data model without `term`: what its own graph says about it, the blank nodes only it uses
// (a shape's property shapes, an rdf:List...), and the triples pointing to it - but not an RDF
// list's rdf:first, which would break the list. The imports are left as they are.
export function deleteNode(dataModel: DataModel, term: Resource): DataModel {
  const { store, dataModelIRI } = dataModel;
  const own = (subject: Term | null, object: Term | null) =>
    store.getQuads(subject, null, object, dataModelIRI);

  const removed = new Set([termKey(term)]);
  // Whether what a reifier is about goes: a statement of, or a link to, something removed.
  const isGone = (triple: Term) =>
    triple.termType === "Quad" &&
    (removed.has(termKey(triple.subject)) || triple.object.equals(term));
  let grew = true;
  while (grew) {
    grew = false;
    for (const quad of ownQuads(dataModel)) {
      const { object, subject } = quad;
      if (isGone(object) && subject.termType === "BlankNode" && !removed.has(termKey(subject))) {
        // What is said about it goes too, unless something else refers to it.
        if (own(null, subject).length === 0) {
          removed.add(termKey(subject));
          grew = true;
        }
        continue;
      }
      if (!removed.has(termKey(quad.subject)) || object.termType !== "BlankNode") continue;
      if (removed.has(termKey(object))) continue;
      if (own(null, object).every((ref) => removed.has(termKey(ref.subject)))) {
        removed.add(termKey(object));
        grew = true;
      }
    }
  }

  const kept = RdfStore.createDefault();
  for (const quad of ownQuads(dataModel)) {
    if (removed.has(termKey(quad.subject)) || isGone(quad.object)) continue;
    if (quad.object.equals(term) && !quad.predicate.equals(rdf("first"))) continue;
    kept.addQuad(quad);
  }
  return commitEdit(dataModel, kept);
}

// Whether an import says anything about `term`: renaming it in the data model would split it in two.
export const isImported = ({ store, importedGraphIRIs }: DataModel, term: Resource): boolean =>
  importedGraphIRIs.some((graph) => store.countQuads(term, null, null, graph) > 0);

// How many triples in the imports point to `term`; renaming leaves them pointing to the old IRI.
export const importedReferences = ({ store, dataModelIRI }: DataModel, term: Resource): number =>
  store.getQuads(null, null, term).filter((quad) => !quad.graph.equals(dataModelIRI)).length;

// Whether anything in the data model or its imports uses `term`, as subject, predicate or object.
export const isUsed = ({ store }: DataModel, term: NamedNode): boolean =>
  store.countQuads(term, null, null, null) > 0 ||
  store.countQuads(null, term, null, null) > 0 ||
  store.countQuads(null, null, term, null) > 0;

// The data model with `from` renamed to `to` everywhere in its own graph. The imports are left as
// they are.
export function renameNode(dataModel: DataModel, from: NamedNode, to: NamedNode): DataModel {
  const swap = <T extends Term>(term: T): T => {
    if (term.equals(from)) return to as unknown as T;
    if (term.termType !== "Quad") return term;
    // A triple term: what reifies a statement keeps reifying it.
    return factory.quad(
      swap(term.subject as Quad_Subject),
      swap(term.predicate as Quad_Predicate),
      swap(term.object as Quad_Object),
    ) as unknown as T;
  };
  const renamed = RdfStore.createDefault();
  for (const quad of ownQuads(dataModel)) {
    renamed.addQuad(
      factory.quad(swap(quad.subject), swap(quad.predicate), swap(quad.object), quad.graph),
    );
  }
  return commitEdit(dataModel, renamed);
}
