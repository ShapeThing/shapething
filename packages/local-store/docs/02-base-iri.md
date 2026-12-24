---
title: Base IRI
---

Each file is a graph named after its path, appended to the base IRI: with the base `http://example.org/`,
`nested/lorem.ttl` is the graph `<http://example.org/nested/lorem>`. The base IRI ends on a `/` or a `#`.

A folder can set its own base IRI in a `.config` file (JSON) at its root, which overrides the `baseUri`
given to the store:

```json
{
  "baseIri": "https://example.com/def/"
}
```

```ts
await store.mount("example");
store.getBaseUri(); // The base IRI in use: from .config, otherwise the one given to the store.
store.getConfiguredBaseUri(); // The base IRI from .config, undefined when the folder sets none.
await store.saveBaseUri(new URL("https://example.com/def/")); // Writes it to .config.
await store.saveConfig({ name: "Example" }); // Writes other settings, such as a name, to .config.
await store.loadConfig(); // Reads .config again, for example once permission to read the folder is given.
```

It is best to execute queries with graphs selected.
This gives the best performance.
