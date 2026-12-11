---
title: SHACL manager
order: 6
---

A React component for managing a data model: the SHACL shapes and the OWL/RDFS ontology it
consists of. You give it the IRI of the data model and a way to load graphs. It follows the
model's `owl:imports`, and lets you browse everything and edit the model's own graph.

A data model is a graph typed `owl:Ontology` or `sh:ShapesGraph`. Older models use
`owl:Ontology` for shapes graphs too; both are supported.

Part of [ShapeThing](https://shapething.com). Everything is shown and edited through the
[SHACL renderer](/documentation/shacl-renderer).
