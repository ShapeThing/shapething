import { ShaclRenderer } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory } from "n3";

const { namedNode } = DataFactory;

const shapes = new URL("./shapes.ttl", import.meta.url);
const data = new URL("./data.ttl", import.meta.url);

// The shape covers part of the data: enableMissingShapesGeneration adds a property for each
// predicate it doesn't declare, in the shape's st:missingPropertiesGroup.
export default function EditOpenWorld() {
  return (
    <ShaclRenderer
      mode="edit"
      enableInterfaceLanguageSwitcher={false}
      enableMissingShapesGeneration
      shapesGraph={shapes}
      dataGraph={data}
      focusNode={namedNode("http://example.org/tidal-garden")}
      nodeShapes={[namedNode("http://example.org/BookShape")]}
    />
  );
}
