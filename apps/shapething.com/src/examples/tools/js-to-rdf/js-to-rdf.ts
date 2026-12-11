import { write } from "@jeswr/pretty-turtle";
import { jsToRdf } from "@shapething/shacl-renderer/tools";
import { DataFactory } from "n3";

const { namedNode } = DataFactory;

export default async function example() {
  const dataGraph = await jsToRdf({
    shapesGraph: new URL("./shapes.ttl", import.meta.url),
    focusNode: namedNode("http://example.org/salt-letters"),
    nodeShapes: [namedNode("http://example.org/BookShape")],
    data: {
      name: "Salt Letters",
      numberOfPages: 88,
      genre: "http://example.org/poetry",
      author: [{ name: "Ilse Varga", birthDate: new Date("1984-02-17") }],
    },
  });

  // The data graph as Turtle.
  const prefixes = { schema: "http://schema.org/", ex: "http://example.org/" };
  return write(dataGraph.getQuads(), { prefixes });
}
