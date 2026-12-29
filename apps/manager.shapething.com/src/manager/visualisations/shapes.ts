import { Parser } from "n3";
import type { NamedNode } from "@rdfjs/types";
import { rdf } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import type { Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import turtle from "./visualisations.ttl?raw";

let shapes: RdfStore | undefined;

// The shapes a st:VisualisationGraph is shown and edited through: the manager's own, so the graph
// needs no link to a shapes graph. One store, as what is made of it is cached by it.
export function visualisationShapes(): RdfStore {
  if (!shapes) {
    shapes = RdfStore.createDefault();
    for (const quad of new Parser().parse(turtle)) shapes.addQuad(quad);
  }
  return shapes;
}

// The shape a visualisation, query or folder is shown through on its page, if it is one (st:viewOf).
export const visualisationView = (store: RdfStore, term: Resource): NamedNode | undefined =>
  store
    .getQuads(term, rdf("type"))
    .flatMap(({ object }) => visualisationShapes().getQuads(null, st("viewOf"), object))
    .map(({ subject }) => subject as NamedNode)[0];
