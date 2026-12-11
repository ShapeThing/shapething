---
title: Props
---

`ShaclRenderer` takes the props below. Only those marked **Required** must be given; — means there is no default.

## Most important props

| Prop         | Default             | Description                                                                                                                   |
| ------------ | ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `nodeShapes` | Found from the data | One or more IRIs of the node shapes. Without them, the shapes that target `focusNode` are used, or else every `sh:NodeShape`. |
| `focusNode`  | —                   | The resource / subject IRI.                                                                                                   |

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
