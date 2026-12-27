---
"@shapething/shacl-renderer": patch
---

`generate` and `jsToRdf` write a text with the content language where the shapes ask for one without a `sh:datatype` on the property itself: with `sh:uniqueLang` or `sh:languageIn`, in a branch of `sh:or`, or because another property with the same predicate is `rdf:langString`. A value of a `sh:or` branch gets the datatype of that branch.
