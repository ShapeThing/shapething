---
title: Facets
---

| Prop                           | Default  | Description                                                                                                                                                                                                                                       |
| ------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `facetChangeMode`              | `"live"` | `"live"` calls `onSubmit` on every change, `"submit"` only when the user applies the filters. <small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-facetchangemode--live-mode">Storybook</a></small>          |
| `enableFacetTypeUnion`         | `false`  | Show the facets of every type together instead of a type selector. <small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-enablefacettypeunion--disabled">Storybook</a></small>                                 |
| `enableFacetOptionCounts`      | `false`  | Show how many resources match each option. <small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-enablefacetoptioncounts--disabled">Storybook</a></small>                                                      |
| `enableFacetTextSearchMerging` | `false`  | Combine every plain text property into one search field. <small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-enablefacettextsearchmerging--disabled">Storybook</a></small>                                   |
| `facetsEndpoint`               | —        | A SPARQL endpoint the facets query instead of the data graph, for data too large to load. <small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-facetsendpoint--facets-from-an-endpoint">Storybook</a></small> |
