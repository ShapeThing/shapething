import { owl, rdf, sh } from "@shapething/shacl-renderer";
import { useDataModel } from "./dataModelContext.ts";
import type { DataModel } from "./loadDataModel.ts";

// What the data model is, as its own graph types it: an owl:Ontology gets the OWL side of the
// manager (Knowledge), a sh:ShapesGraph the SHACL side (Shapes). Whatever it is not is hidden,
// imported terms included. An untyped data model is neither, until its page types it.
export type Vocabularies = { owl: boolean; shacl: boolean };

export function vocabulariesOf({ store, dataModelIRI }: DataModel): Vocabularies {
  const typed = (type: ReturnType<typeof owl>) =>
    store.countQuads(dataModelIRI, rdf("type"), type, dataModelIRI) > 0;
  return { owl: typed(owl("Ontology")), shacl: typed(sh("ShapesGraph")) };
}

export function useVocabularies(): Vocabularies {
  return vocabulariesOf(useDataModel());
}
