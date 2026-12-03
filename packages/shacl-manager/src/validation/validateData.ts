import type { Quad } from "@rdfjs/types";
import { Parser, Store } from "n3";
import { RdfStore } from "rdf-stores";
import { Engine } from "shacl-engine";
import { factory } from "../data-model/rdf.ts";

// shacl-engine writes its report into a dataset its factory makes. rdf-data-factory, as the renderer
// gives it, takes the null language shacl-engine asks some literals with.
const engineFactory = Object.assign(Object.create(factory) as typeof factory, {
  dataset: (quads?: Quad[]) => new Store(quads),
});

export type Validation =
  | { conforms: true; data: RdfStore }
  | { conforms: false; data: RdfStore; report: RdfStore };

// Turtle (or N-Triples) to validate, in the default graph.
export function parseData(turtle: string): RdfStore {
  const store = RdfStore.createDefault();
  for (const quad of new Parser().parse(turtle)) {
    store.addQuad(factory.quad(quad.subject, quad.predicate, quad.object));
  }
  return store;
}

// The data validated against every shape of the data model and its imports, as the shapes' own
// targets select its nodes. A sh:deactivated shape is left out (by shacl-engine itself).
export async function validateData(shapesGraph: RdfStore, data: RdfStore): Promise<Validation> {
  const engine = new Engine(shapesGraph.asDataset(), { factory: engineFactory, details: true });
  const result = await engine.validate({ dataset: data.asDataset() });
  if (result.conforms) return { conforms: true, data };
  const report = RdfStore.createDefault();
  for (const quad of result.dataset.match()) report.addQuad(quad);
  return { conforms: false, data, report };
}
