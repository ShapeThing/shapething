---
"@shapething/shacl-renderer": minor
---

`select` takes SPARQL functions of the caller's own: `select(query, store, {}, { extensionFunctions: { "https://example.org/shout": async ([term]) => … } })`. `focusNodeLabel` is exported, for the label of a resource by the `shui:LabelRole` of its node shapes.
