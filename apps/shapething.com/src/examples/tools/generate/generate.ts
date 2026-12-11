import { write } from "@jeswr/pretty-turtle";
import { generate } from "@shapething/shacl-renderer/tools";
import { DataFactory } from "n3";

const { namedNode } = DataFactory;

export default async function example() {
  const dataGraph = await generate({
    shapesGraph: new URL("./shapes.ttl", import.meta.url),
    focusNode: namedNode("http://example.org/generated-book"),
    nodeShapes: [namedNode("http://example.org/BookShape")],
    // The same seed gives the same book every time.
    seed: 42,
  });

  // The data graph as Turtle.
  const prefixes = { schema: "http://schema.org/", ex: "http://example.org/" };
  return write(dataGraph.getQuads(), { prefixes });
}
