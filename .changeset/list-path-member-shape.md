---
"@shapething/shacl-renderer": minor
---

A property shape with SHACL 1.0's path over the members of an `rdf:List`, `sh:path ( ex:authors [ sh:zeroOrMorePath rdf:rest ] rdf:first )`, now renders as the same list a `sh:memberShape` property does: reordering, adding and removing in edit mode, and order and duplicates kept in view mode. The shape's own constraints apply to each member, and `sh:minCount`/`sh:maxCount` limit the length of the list. Validation is unchanged. `rdfToJs`, `jsToRdf`, `shaclToType` and `generate` treat it as an array, named after the property that holds the list. A validation message about one member shows at that member.
