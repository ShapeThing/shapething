import { ShaclRenderer } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory } from "n3";

const { namedNode } = DataFactory;

const data = new URL("./data.ttl", import.meta.url);

// No shapesGraph: enableMissingShapesGeneration makes a shape from the data, with a viewer for each
// predicate the book has.
export default function ViewWithoutShapes() {
  return (
    <ShaclRenderer
      mode="view"
      enableInterfaceLanguageSwitcher={false}
      enableMissingShapesGeneration
      dataGraph={data}
      focusNode={namedNode("http://example.org/tidal-garden")}
      // The generated shape is named after the class of the book.
      nodeShapes={[namedNode("http://schema.org/Book")]}
    />
  );
}
