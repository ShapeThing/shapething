---
"@shapething/shacl-renderer": minor
---

Breaking: the tools (`shaclToType`, `rdfToJs`, `jsToRdf`, `generate`) take an `RdfSource` for `shapesGraph`, `dataGraph` and `scoresGraph`, like the renderer's graph props: a URL, RDF text, quads, a store, or a list of these, loaded the same way, `owl:imports` included. `shaclToType` and `jsToRdf` are now async. `jsToRdf` and `generate` no longer write into the `dataGraph` you pass: a store is copied, and the returned store holds the existing data plus the new resource.
