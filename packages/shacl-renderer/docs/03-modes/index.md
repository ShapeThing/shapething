---
title: Modes
---

The `mode` prop decides what the renderer does with the shapes and the data. Edit, view and report mode show one [resource](https://shapething.com/documentation/glossary#resource), the focus node. Facet, table, calendar and list mode have no focus node: they show every resource the node shapes target. Triples mode shows the data graph itself.

| Mode                                                         | Shows                                                             |
| ------------------------------------------------------------ | ----------------------------------------------------------------- |
| [`"edit"`](/documentation/shacl-renderer/modes/edit)         | A form for the focus node. The default.                           |
| [`"view"`](/documentation/shacl-renderer/modes/view)         | The focus node, read-only, or what changed in it.                 |
| [`"report"`](/documentation/shacl-renderer/modes/report)     | A SHACL validation report, under the properties it is about.      |
| [`"facet"`](/documentation/shacl-renderer/modes/facet)       | Filters, which make a filter shape for a table, calendar or list. |
| [`"table"`](/documentation/shacl-renderer/modes/table)       | Every targeted resource as a row.                                 |
| [`"calendar"`](/documentation/shacl-renderer/modes/calendar) | Every targeted resource as an event, by its dates.                |
| [`"list"`](/documentation/shacl-renderer/modes/list)         | Every targeted resource as an item.                               |
| [`"triples"`](/documentation/shacl-renderer/modes/triples)   | Every triple of the data graph, to edit.                          |
