---
title: Props
---

`ShaclRenderer` takes the props below; — means there is no default.

## Most important props

| Prop          | Default             | Description                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `shapesGraph` | An empty graph      | The SHACL shapes graph, an [`RdfSource`](/documentation/shacl-renderer/props/rdf-source). Without it, the shapes come from the data: the shape a resource names with `sh:shape` is fetched, or, with `enableMissingShapesGeneration`, a shape is made from the predicates in the data (see [Edit without shapes](/documentation/shacl-renderer/modes/edit/without-shapes)). Not needed in report mode. |
| `dataGraph`   | An empty graph      | The data to edit, an [`RdfSource`](/documentation/shacl-renderer/props/rdf-source). Without it, the form starts empty, as for a new resource.                                                                                                                                                                                                                                                          |
| `focusNode`   | —                   | The resource / subject IRI.                                                                                                                                                                                                                                                                                                                                                                            |
| `nodeShapes`  | Found from the data | One or more IRIs of the node shapes. Without them, the shapes that target `focusNode` are used, or else every `sh:NodeShape`.                                                                                                                                                                                                                                                                          |
| `mode`        | `"edit"`            | What the renderer does with the shapes and the data, see [Modes](/documentation/shacl-renderer/modes).                                                                                                                                                                                                                                                                                                 |
| `onSubmit`    | —                   | Called with a `SubmitResult` when the form is submitted: the edited data graph, with the additions and deletions. Without it, the edits go nowhere.                                                                                                                                                                                                                                                    |

## Other props

- [Graphs](/documentation/shacl-renderer/props/graphs)
- [RdfSource](/documentation/shacl-renderer/props/rdf-source)
- [Mode and widgets](/documentation/shacl-renderer/props/mode-and-widgets)
- [Events](/documentation/shacl-renderer/props/events)
- [Languages](/documentation/shacl-renderer/props/languages)
- [Layout and appearance](/documentation/shacl-renderer/props/layout-and-appearance)
- [Editing](/documentation/shacl-renderer/props/editing)
- [Facets](/documentation/shacl-renderer/props/facets)
- [Table, calendar and list](/documentation/shacl-renderer/props/table-calendar-and-list)
- [Loading](/documentation/shacl-renderer/props/loading)
- [Debugging](/documentation/shacl-renderer/props/debugging)
