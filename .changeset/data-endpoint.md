---
"@shapething/shacl-renderer": minor
---

Breaking: `facetsEndpoint` is renamed to `dataEndpoint` (and the web component's `facets-endpoint` attribute to `data-endpoint`), as it is no longer used by facet mode alone. The SPARQL endpoint is queried instead of the data graph by facet mode, by table, calendar and list mode, and for the values of `sh:values` node expressions.
