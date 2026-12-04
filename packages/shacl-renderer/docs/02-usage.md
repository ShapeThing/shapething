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
      mode="edit" // "edit" | "view" | "facet"
      onSubmit={(result: SubmitResult) => {
        // result.dataGraph is a snapshot of the edited data;
        // result.additions / result.deletions are the quads that changed.
        console.log(result.additions, result.deletions);
      }}
    />
  );
}
```

`ShaclRenderer` accepts any subset of the `Environment` fields. Fields you leave out fall back to
their defaults. When `nodeShapes` is omitted, it is resolved from the shapes that target the
`focusNode`. The package also exports the types you need to configure it, write a custom widget,
or write your own preprocessor: `Environment`, `RawEnvironment`, `SubmitResult`, `Preprocessor`,
`WidgetProps`, `WidgetComponent`, `WidgetMeta`, `Widgets`, `PropertyUIElement`, and the values
`defaultPreprocessors`, `defaultWidgets`, `defaultEnvironment` and `minimalEnvironment`.
