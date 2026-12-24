import type { NamedNode, Quad_Subject } from "@rdfjs/types";
import { compileFilter, rdf, sh, xsd } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { factory } from "../data-model/rdf.ts";
import type { Hierarchy } from "./roles.ts";
import { withSubClasses } from "./subClasses.ts";

// The shape the filters above a hierarchy's tree are made of, for the renderer's facet mode: a node
// shape with the hierarchy's target classes, a text search over every text field its instances
// have, and its st:FacetRole property shapes, in a copy of the shapes graph so each keeps its own
// path, name, sh:class and widget.
export type FacetShape = { shapesGraph: RdfStore; nodeShape: NamedNode };

// By the shapes graph, the hierarchy and the text fields: all a facet shape is made of.
const facetShapes = new WeakMap<RdfStore, WeakMap<Hierarchy, Map<string, FacetShape>>>();

// The text fields of the hierarchy's instances in the data: the predicates of their plain and
// language-tagged literals.
function textFields(data: RdfStore, { memberClasses }: Hierarchy): NamedNode[] {
  const fields = new Map<string, NamedNode>();
  const seen = new Set<string>();
  for (const type of withSubClasses(memberClasses, data)) {
    for (const { subject } of data.readQuads(null, rdf("type"), type, null)) {
      if (seen.has(subject.value)) continue;
      seen.add(subject.value);
      for (const { predicate, object } of data.readQuads(subject, null, null, null)) {
        if (object.termType !== "Literal" || predicate.termType !== "NamedNode") continue;
        if (fields.has(predicate.value)) continue;
        const datatype = object.datatype.value;
        if (datatype === xsd("string").value || datatype === rdf("langString").value) {
          fields.set(predicate.value, predicate);
        }
      }
    }
  }
  return [...fields.values()].sort((a, b) => a.value.localeCompare(b.value));
}

// The same for the same shapes, hierarchy and text fields, so the renderer keeps its state: also after
// an edit of the data that adds no field.
export function facetShapeOf(shapes: RdfStore, data: RdfStore, hierarchy: Hierarchy): FacetShape {
  let byHierarchy = facetShapes.get(shapes);
  if (!byHierarchy) facetShapes.set(shapes, (byHierarchy = new WeakMap()));
  let byFields = byHierarchy.get(hierarchy);
  if (!byFields) byHierarchy.set(hierarchy, (byFields = new Map()));
  const fields = textFields(data, hierarchy);
  const fieldsKey = fields.map(({ value }) => value).join(" ");
  const known = byFields.get(fieldsKey);
  if (known) return known;

  const shapesGraph = RdfStore.createDefault();
  for (const quad of shapes.readQuads(null, null, null, null)) shapesGraph.addQuad(quad);
  const add = (
    subject: Quad_Subject,
    predicate: NamedNode,
    object: Parameters<typeof factory.quad>[2],
  ) => shapesGraph.addQuad(factory.quad(subject, predicate, object));
  const nodeShape = factory.namedNode(`urn:shapething:facets:${crypto.randomUUID()}`);
  add(nodeShape, rdf("type"), sh("NodeShape"));
  for (const type of hierarchy.classes) add(nodeShape, sh("targetClass"), type);

  if (fields.length > 0) {
    const search = factory.blankNode();
    add(nodeShape, sh("property"), search);
    add(search, sh("name"), factory.literal("Search", "en"));
    add(search, sh("name"), factory.literal("Zoeken", "nl"));
    add(search, sh("order"), factory.literal("-1", xsd("integer")));
    const path = factory.blankNode();
    add(search, sh("path"), path);
    let list: Quad_Subject = factory.blankNode();
    add(path, sh("alternativePath"), list);
    fields.forEach((field, index) => {
      add(list, rdf("first"), field);
      const rest = index === fields.length - 1 ? rdf("nil") : factory.blankNode();
      add(list, rdf("rest"), rest);
      if (rest.termType === "BlankNode") list = rest;
    });
  }
  for (const property of hierarchy.facets) add(nodeShape, sh("property"), property);

  const facetShape = { shapesGraph, nodeShape };
  byFields.set(fieldsKey, facetShape);
  return facetShape;
}

// The facets query the default graph; the manager keeps a graph's quads in its named graph.
const defaultGraphs = new WeakMap<RdfStore, RdfStore>();

export function inDefaultGraph(store: RdfStore): RdfStore {
  let copy = defaultGraphs.get(store);
  if (!copy) {
    copy = RdfStore.createDefault();
    for (const { subject, predicate, object } of store.readQuads(null, null, null, null)) {
      copy.addQuad(factory.quad(subject, predicate, object));
    }
    defaultGraphs.set(store, copy);
  }
  return copy;
}

// The root node of a filter shape store: its one sh:NodeShape, as facet mode writes it. The shape's
// identity, for filtering by it (filterPattern) or restoring it into the renderer (HierarchyFacets).
export function filterRoot(store: RdfStore): NamedNode | undefined {
  const root = store.getQuads(null, rdf("type"), sh("NodeShape"), null)[0]?.subject;
  return root?.termType === "NamedNode" ? root : undefined;
}

// What the facets' filter shape lets through, as a pattern over ?this; empty when nothing is
// chosen. Compiled by the renderer, as the facets' own counts are.
// `data`, the data graph the tree queries, has its text searched in JavaScript (see the renderer's
// CompileOptions.localStore).
export function filterPattern(
  filterShape: RdfStore | undefined,
  shapes: RdfStore,
  data: RdfStore,
): string {
  const rootNode = filterShape && filterRoot(filterShape);
  if (!filterShape || !rootNode) return "";
  return compileFilter(
    { store: filterShape, rootNode },
    { classGraphs: [shapes, data], localStore: data },
  );
}
