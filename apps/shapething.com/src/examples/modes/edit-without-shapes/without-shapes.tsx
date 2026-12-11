import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory } from "n3";
import { useState } from "react";

const { namedNode } = DataFactory;

const data = new URL("./data.ttl", import.meta.url);

// No shapesGraph: enableMissingShapesGeneration makes a shape from the data, with a field for each
// predicate the book has.
export default function EditWithoutShapes() {
  const [saved, setSaved] = useState<SubmitResult>();

  return (
    <>
      <ShaclRenderer
        mode="edit"
        enableInterfaceLanguageSwitcher={false}
        enableMissingShapesGeneration
        dataGraph={data}
        focusNode={namedNode("http://example.org/tidal-garden")}
        // The generated shape is named after the class of the book.
        nodeShapes={[namedNode("http://schema.org/Book")]}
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
