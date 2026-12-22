---
"@shapething/shacl-renderer": patch
---

`select` returned no rows for a `SELECT DISTINCT` over a single triple pattern when the triples are in a named graph: Comunica answers those from the store's index of distinct terms, in the default graph only. It now sees every graph there too, as it does for any other query.
