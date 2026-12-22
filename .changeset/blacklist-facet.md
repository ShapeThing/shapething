---
"@shapething/shacl-renderer": minor
---

A new `st:BlacklistFacet` leaves out every resource that has one of the picked values, searched for by label as in `st:AutoCompleteFacet`. It writes plain SHACL, `sh:not [ sh:in ( … ) ]`; a resource without any value on the path stays.
