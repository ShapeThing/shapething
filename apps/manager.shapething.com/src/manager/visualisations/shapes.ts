import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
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
