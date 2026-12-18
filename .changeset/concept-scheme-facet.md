---
"@shapething/shacl-renderer": minor
---

A new `st:ConceptSchemeFacet` filters by concept schemes. It shows them as a hierarchy derived from the `skos:broadMatch`/`skos:narrowMatch` links stated between the schemes' own concepts (projected through `skos:inScheme`), writes the picked schemes as `st:schemeIn`, and matches a value that is a picked scheme or any narrower one. Several unrelated picks read as a comma-set (`A, B, C`); a pick together with one of its descendants reads as a trail (`A › B › C`).
