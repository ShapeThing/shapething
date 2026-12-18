import type { RdfStore } from "rdf-stores";
import { rdf } from "@shapething/shacl-renderer";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";

const conceptScheme = factory.namedNode("http://www.w3.org/2004/02/skos/core#ConceptScheme");

/**
 * The one concept scheme the loaded data graph declares in its own graph, if it declares exactly
 * one - the scheme whose shui:ClassificationRole chip would only repeat the context every page of
 * that graph is already in (a viewer of a single thesaurus, say). Undefined when the graph declares
 * none or several: with several, each is worth showing, and with none there is nothing to hide.
 * Only the graph's own triples count, not schemes an owl:imports target happens to declare.
 */
export function contextScheme(dataModel: DataModel): Resource | undefined {
  const { store, dataModelIRI } = dataModel;
  let byIri = byStore.get(store);
  if (!byIri) byStore.set(store, (byIri = new Map()));
  const key = dataModelIRI.value;
  if (!byIri.has(key)) {
    const schemes = new Map<string, Resource>();
    for (const { subject } of store.getQuads(null, rdf("type"), conceptScheme, dataModelIRI)) {
      if (subject.termType === "NamedNode") schemes.set(termKey(subject), subject);
    }
    byIri.set(key, schemes.size === 1 ? ([...schemes.values()][0] ?? null) : null);
  }
  return byIri.get(key) ?? undefined;
}

// Per store (an edit makes a new one), so a re-render doesn't scan the graph again - the tree
// re-renders on every scroll.
const byStore = new WeakMap<RdfStore, Map<string, Resource | null>>();
