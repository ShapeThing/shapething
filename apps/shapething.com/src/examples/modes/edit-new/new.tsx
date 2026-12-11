import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory } from "n3";
import { useState } from "react";

const { namedNode } = DataFactory;

const shapes = new URL("./shapes.ttl", import.meta.url);

// No dataGraph: the form starts empty. The focus node is the IRI the new book gets.
export default function EditNewBook() {
  const [saved, setSaved] = useState<SubmitResult>();

  return (
    <>
      <ShaclRenderer
        mode="edit"
        enableInterfaceLanguageSwitcher={false}
        shapesGraph={shapes}
        focusNode={namedNode("http://example.org/new-book")}
        nodeShapes={[namedNode("http://example.org/BookShape")]}
        onSubmit={setSaved}
      />
      {saved && <p>Saved: {saved.additions.length} triples added.</p>}
    </>
  );
}
