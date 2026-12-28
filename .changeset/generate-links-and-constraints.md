---
"@shapething/shacl-renderer": patch
---

`generate` makes data that fits more shapes. A property with `sh:class` and `sh:nodeKind sh:IRI` links to an existing resource, also when it has an `sh:node` for how that resource is shown, and `sh:in` goes before `sh:node`. Values follow `sh:pattern`, `sh:lessThan` and `sh:lessThanOrEquals`, required reifiers are made (`sh:reificationRequired`), and a property whose path can't be written to is skipped instead of failing.
