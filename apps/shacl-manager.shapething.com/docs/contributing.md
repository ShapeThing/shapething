---
title: Contributing
---

```
src/
  App.tsx            The website: projects (a folder or a SPARQL endpoint), the start screen, git
  project.ts         A project's graphs: listing them, their roles, loading and saving
  manager/
    index.tsx        The ShaclManager component, the editor of one data model
    app/             The shell: layout, sidebar, breadcrumb, routing, the meta view, editing
    data-model/      Loading, graph roles, the import cache, URL segments, edits, the query cache
    shacl/           The Shapes perspective: routes, list tabs, queries/ and shapes/
    owl/             The Knowledge perspective: routes, the property index, queries/ and shapes/
    examples/        Example data models used by the stories
```

Some conventions:

- **Queries are `.rq` files.** `import query from "./x.rq"` gives the query string, typed by a
  generated `.rq.d.ts`, and `select()` from the renderer runs it. The queries share input
  variables, bound by the caller:
  - `?dataModel` is the model's graph IRI.
  - `?origin` is `"managed"` (declared in that graph) or `"imported"` (declared in any other).
  - `?subject` and `?kind` say which page the query is for: a `"shape"`, `"class"` or `"group"`.
- **Results are cached per store** (`data-model/storeCache.ts`), and components suspend on them
  with `use()`. An edit creates a new store, so nothing goes stale.
- **The renderer does the rendering.** A node's page is the renderer showing the node through a
  meta shape in `shapes/`. Editing uses the same shape, plus a layout in `*.edit.ttl`. To change
  what a page shows, change its shape, not the code.

```sh
pnpm --filter @shapething/shacl-manager test        # unit tests
pnpm --filter @shapething/shacl-manager storybook   # the example models in a browser
pnpm lint                                           # from the repository root
```
