import { ShaclRenderer } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory } from "n3";

const { namedNode } = DataFactory;

const shapes = new URL("./shapes.ttl", import.meta.url);
const data = new URL("./data.ttl", import.meta.url);

export default function ViewNodeExpressions() {
  return (
    <ShaclRenderer
      mode="view"
      enableInterfaceLanguageSwitcher={false}
      shapesGraph={shapes}
      dataGraph={data}
      focusNode={namedNode("http://example.org/tidal-garden")}
      nodeShapes={[namedNode("http://example.org/BookShape")]}
    />
  );
}
