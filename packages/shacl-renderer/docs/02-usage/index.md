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

`ShaclRenderer` takes the props below. Only those marked **Required** must be given; — means there is no default.

### Most important props

| Prop         | Default             | Description                                                                                                                   |
| ------------ | ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `nodeShapes` | Found from the data | One or more IRIs of the node shapes. Without them, the shapes that target `focusNode` are used, or else every `sh:NodeShape`. |
| `focusNode`  | —                   | The resource / subject IRI.                                                                                                   |

### Other props

See:

- [Graphs](/packages/shacl-renderer/docs/usage/graphs)
- [Mode and widgets](/packages/shacl-renderer/docs/usage/mode-and-widgets)
- [Events](/packages/shacl-renderer/docs/usage/events)
- [Languages](/packages/shacl-renderer/docs/usage/languages)
- [Layout and appearance](/packages/shacl-renderer/docs/usage/layout-and-appearance)
- [Editing](/packages/shacl-renderer/docs/usage/editing)
- [Facets](/packages/shacl-renderer/docs/usage/facets)
- [Table, calendar and list](/packages/shacl-renderer/docs/usage/table-calendar-and-list)
- [Loading](/packages/shacl-renderer/docs/usage/loading)
- [Debugging](/packages/shacl-renderer/docs/usage/debugging)
