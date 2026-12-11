import { ShaclRenderer } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory } from "n3";

const { namedNode } = DataFactory;

const shapes = new URL("./shapes.ttl", import.meta.url);
const data = new URL("./data.ttl", import.meta.url);

export default function GardenCalendar() {
  return (
    <ShaclRenderer
      mode="calendar"
      enableInterfaceLanguageSwitcher={false}
      shapesGraph={shapes}
      dataGraph={data}
      nodeShapes={[namedNode("http://example.org/EventShape")]}
      calendarDate="2026-04-01"
    />
  );
}
