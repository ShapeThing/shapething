---
"@shapething/shacl-renderer": minor
---

Breaking: the `filterShape` prop is renamed to `filterGraph` and is now an `RdfSource`, like the other graph props. Facet mode's `onSubmit` `dataGraph` is passed as is and narrows at once; any other source (Turtle, a file URL, quads) is loaded first, keeping the previous filter meanwhile. The new `filterShape` prop names the `sh:NodeShape` in `filterGraph` to filter by; unset, `filterGraph` must hold exactly one top-level node shape (an IRI no other shape points to, as facet mode writes it): more than one, or none, is an error instead of a silent pick.
