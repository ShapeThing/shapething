import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory } from "n3";
import { useState } from "react";

const { namedNode } = DataFactory;

const shapes = new URL("./shapes.ttl", import.meta.url);
const data = new URL("./data.ttl", import.meta.url);

export default function EditExistingBook() {
  const [saved, setSaved] = useState<SubmitResult>();

  return (
    <>
      <ShaclRenderer
        mode="edit"
        enableInterfaceLanguageSwitcher={false}
        shapesGraph={shapes}
        dataGraph={data}
        focusNode={namedNode("http://example.org/tidal-garden")}
        nodeShapes={[namedNode("http://example.org/BookShape")]}
        onSubmit={setSaved}
      />
      {saved && (
        <p>
          Saved: {saved.additions.length} triples added, {saved.deletions.length} removed.
        </p>
      )}
    </>
  );
}
