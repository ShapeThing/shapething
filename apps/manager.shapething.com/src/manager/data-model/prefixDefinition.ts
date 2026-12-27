import type { NamedNode, Quad } from "@rdfjs/types";
import { sh } from "@shapething/shacl-renderer";
import type { DataModel } from "./loadDataModel.ts";
import { factory } from "./rdf.ts";

const VANN = "http://purl.org/vocab/vann/";
const preferredPrefix = factory.namedNode(`${VANN}preferredNamespacePrefix`);
const preferredUri = factory.namedNode(`${VANN}preferredNamespaceUri`);

// A graph's IRI and its namespace are often the same but for the separator.
const bare = (iri: string) => iri.replace(/[#/]+$/, "");

// Where `graph` says what a prefix stands for, as triples about itself: its own preferred prefix
// (vann:preferredNamespacePrefix) and its sh:declare for it. An @prefix is no triple, so that alone
// defines nothing. `namespace`: only when it stands for that; any namespace without it.
export function prefixQuads(
  { store }: Pick<DataModel, "store">,
  graph: NamedNode,
  prefix: string,
  namespace?: string,
): Quad[] {
  const fits = (iris: string[]) =>
    namespace === undefined || iris.some((iri) => bare(iri) === bare(namespace));

  const uris = store.getQuads(graph, preferredUri, null, graph);
  const own = store
    .getQuads(graph, preferredPrefix, null, graph)
    .filter(({ object }) => object.value.trim() === prefix);
  const preferred =
    own.length > 0 && (uris.length === 0 || fits(uris.map(({ object }) => object.value)))
      ? own
      : [];

  const declared = store.getQuads(graph, sh("declare"), null, graph).filter(({ object }) => {
    if (object.termType !== "BlankNode" && object.termType !== "NamedNode") return false;
    const values = (predicate: NamedNode) =>
      store.getQuads(object, predicate, null, graph).map((quad) => quad.object.value);
    return values(sh("prefix")).includes(prefix) && fits(values(sh("namespace")));
  });
  return [...preferred, ...declared];
}

// Per store, as an edit makes a new one: asked for each row of the sidebar's trees.
const known = new WeakMap<DataModel["store"], Map<string, NamedNode[]>>();

// The graphs that define a prefix, best first: one whose own prefix it is, then one that declares
// it, each time the data model itself before its imports.
export function prefixDefinitions(
  dataModel: DataModel,
  prefix: string,
  namespace: string,
): NamedNode[] {
  const { store, dataModelIRI, importedGraphIRIs } = dataModel;
  let byPrefix = known.get(store);
  if (!byPrefix) known.set(store, (byPrefix = new Map()));
  const key = `${prefix} ${namespace}`;
  let graphs = byPrefix.get(key);
  if (!graphs) {
    const found = [dataModelIRI, ...importedGraphIRIs].map((graph) => ({
      graph,
      quads: prefixQuads(dataModel, graph, prefix, namespace),
    }));
    const isOwnPrefix = (quads: Quad[]) =>
      quads.some(({ predicate }) => predicate.equals(preferredPrefix));
    graphs = [
      ...found.filter(({ quads }) => isOwnPrefix(quads)),
      ...found.filter(({ quads }) => quads.length > 0 && !isOwnPrefix(quads)),
    ].map(({ graph }) => graph);
    byPrefix.set(key, graphs);
  }
  return graphs;
}
