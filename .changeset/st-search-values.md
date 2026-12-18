---
"@shapething/shacl-renderer": minor
---

New `st:searchValues`: on a property shape, IRIs `shui:IRIEditor` searches alongside the ones its own data and shapes graphs already hold, for a host handing in IRIs of its own, e.g. the graphs of the project a form is edited in. Unlike `st:suggestedValues`, they are offered only once something is typed, as search results, never as the values shown before that; each bundle comes under the heading its `rdfs:label` names, so a host can group its own source. An item of the list is an IRI, or a bundle `[ rdfs:label "…" ; rdf:value ( … ) ]`.
