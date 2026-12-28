import { ShaclRenderer } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";

const data = new URL("./data.ttl", import.meta.url);

export default function BookTriples() {
  return (
    <ShaclRenderer
      mode="triples"
      enableInterfaceLanguageSwitcher={false}
      shapesGraph=""
      dataGraph={data}
      onSubmit={({ additions, deletions }) => console.log(additions, deletions)}
    />
  );
}
