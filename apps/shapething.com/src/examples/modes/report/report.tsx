import { ShaclRenderer } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";

const shapes = new URL("./shapes.ttl", import.meta.url);
const data = new URL("./data.ttl", import.meta.url);
const report = new URL("./report.ttl", import.meta.url);

export default function BookReport() {
  return (
    <ShaclRenderer
      mode="report"
      enableInterfaceLanguageSwitcher={false}
      shapesGraph={shapes}
      dataGraph={data}
      validationReport={report}
    />
  );
}
