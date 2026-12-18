---
"@shapething/shacl-renderer": minor
---

A `shui:ClassificationRole` value that is a resource (e.g. a linked concept's own scheme) is now labelled by the shape that describes _it_ — the classification property shape's `sh:node`, or a node shape targeting its `sh:class` — rather than by the enclosing property's value shape. A `skos:ConceptScheme` therefore shows its own `dct:title`/`skos:prefLabel` instead of falling back to its local name. Its chip colour, when no `st:ColorRole` applies, is keyed on the value's IRI rather than its label, so a value reads the same colour in every language (and matches a host's own chips, such as the SHACL manager's hierarchy tree).
