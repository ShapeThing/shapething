import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { write } from "@jeswr/pretty-turtle";
import { DataFactory } from "n3";
import { useState } from "react";

const { namedNode } = DataFactory;

const shapes = new URL("./shapes.ttl", import.meta.url);
const data = new URL("./data.ttl", import.meta.url);

// Facet mode hands onSubmit a filter shape: the books that match the chosen filters. It is
// shown here as Turtle.
export default function SearchBooks() {
  const [filterShape, setFilterShape] = useState("");

  const onSubmit = async ({ dataGraph }: SubmitResult) => {
    const prefixes = {
      sh: "http://www.w3.org/ns/shacl#",
      schema: "http://schema.org/",
      ex: "http://example.org/",
    };
    setFilterShape(await write(dataGraph.getQuads(), { prefixes }));
  };

  return (
    <>
      <ShaclRenderer
        mode="facet"
        enableInterfaceLanguageSwitcher={false}
        shapesGraph={shapes}
        dataGraph={data}
        nodeShapes={[namedNode("http://example.org/BookShape")]}
        onSubmit={onSubmit}
      />
      {filterShape && <pre>{filterShape}</pre>}
    </>
  );
}
