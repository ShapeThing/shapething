import type { NamedNode } from "@rdfjs/types";
import { rdf } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { withValue } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";

// A folder, a query or a chart says which folder it is in. Changed by dragging it in the tree
// (FolderDrag.tsx), not in its form.
export const isPartOf: NamedNode = factory.namedNode("http://purl.org/dc/terms/isPartOf");

export const isFolder = (store: RdfStore, term: Resource): boolean =>
  store.countQuads(term, rdf("type"), st("Folder"), null) > 0;

// What is directly in a folder: the folders first, then what is drawn, then the queries for it,
// each by what it is called.
export function contentsOf(
  store: RdfStore,
  folder: Resource,
  labelOf: (term: Resource) => string,
): { term: Resource; label: string }[] {
  const rank = (term: Resource) =>
    isFolder(store, term) ? 0 : store.countQuads(term, rdf("type"), st("Query"), null) > 0 ? 2 : 1;
  return store
    .getQuads(null, isPartOf, folder)
    .map(({ subject }) => ({ term: subject as Resource, label: labelOf(subject as Resource) }))
    .sort((a, b) => rank(a.term) - rank(b.term) || a.label.localeCompare(b.label));
}

// The data model with `term` in `folder`, or in none.
export const moveToFolder = (
  dataModel: DataModel,
  term: Resource,
  folder: Resource | undefined,
): DataModel => withValue(dataModel, term, isPartOf, folder);

// A row of the tree by its key: the keys of the rows above it, then its own (HierarchyTree's childKey).
export type Place = { key: string; term: Resource };

// Whether a row can move to `target`, the top without one: not to where it is, nor into itself or
// what is in it.
export const canMove = (
  { key, parent }: { key: string; parent: Place | undefined },
  target: Place | undefined,
): boolean =>
  target?.key !== parent?.key &&
  !(target && (target.key === key || target.key.startsWith(`${key}\u0000`)));
