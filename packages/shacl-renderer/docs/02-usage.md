---
title: Usage
---

```tsx
import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory } from "rdf-data-factory";

const factory = new DataFactory();

export function PersonForm() {
  return (
    <ShaclRenderer
      // Either graph can be a URL, a string of RDF (Turtle, JSON-LD, ...), an RdfStore or quads.
      shapesGraph={new URL("https://example.org/shapes.ttl")}
      dataGraph={new URL("https://example.org/people/alice.ttl")}
      focusNode={factory.namedNode("https://example.org/people/alice")}
      nodeShapes={[factory.namedNode("https://example.org/shapes#PersonShape")]}
      mode="edit" // "edit", "view", "report", "facet", "table", "calendar", "list" or "triples"
      onSubmit={(result: SubmitResult) => {
        // result.dataGraph is a snapshot of the edited data;
        // result.additions / result.deletions are the quads that changed.
        console.log(result.additions, result.deletions);
      }}
    />
  );
}
```

The `mode` prop decides what the renderer does with the shapes and the data: a form, a read-only view, a table and more. Each is described, with a live example, under [Modes](/documentation/shacl-renderer/modes).

All props are described under [Props](/documentation/shacl-renderer/props).
