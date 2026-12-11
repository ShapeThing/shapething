import { rdfToJs } from "@shapething/shacl-renderer/tools";
import { DataFactory } from "n3";

const { namedNode } = DataFactory;

export default async function example() {
  const book = await rdfToJs({
    shapesGraph: new URL("./shapes.ttl", import.meta.url),
    dataGraph: new URL("./data.ttl", import.meta.url),
    focusNode: namedNode("http://example.org/tidal-garden"),
    nodeShapes: [namedNode("http://example.org/BookShape")],
    languages: ["en"],
  });
  return book;
}
