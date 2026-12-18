---
"@shapething/shacl-renderer": minor
---

`Environment.enableFacetSingleOptionHiding` hides a facet that offers a single option (or none at all): with nothing to choose between, it can only ever narrow to that one value, so it isn't worth a row. Facets report their own option count through the new `FacetWidgetProps.reportOptionCount`, so only option-list facets (`st:CategoryFacet`, `st:AutoCompleteFacet`, `st:SubClassFacet`, `st:ConceptSchemeFacet`) are affected - a range, text search, count or map facet never reports and is never hidden.
