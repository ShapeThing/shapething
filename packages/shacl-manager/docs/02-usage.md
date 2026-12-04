---
title: Usage
---

```tsx
import type { NamedNode } from "@rdfjs/types";
import { dereferenceUrl } from "@shapething/shacl-renderer";
import { ShaclManager, type Changes, type LoadGraph } from "@shapething/shacl-manager";
import { DataFactory } from "rdf-data-factory";

const factory = new DataFactory();

// Every quad comes back in the graph that was asked for, with the prefixes the document declared.
const loadGraph: LoadGraph = async (graph: NamedNode) => {
  const prefixes = new Map<string, string>();
  const store = await dereferenceUrl(new URL(graph.value), new Map(), undefined, prefixes);
  return {
    quads: store
      .getQuads()
      .map((quad) => factory.quad(quad.subject, quad.predicate, quad.object, graph)),
    prefixes: Object.fromEntries(prefixes),
  };
};

export function App() {
  return (
    <ShaclManager
      dataModelIRI={factory.namedNode("https://example.org/model#")}
      loadGraph={loadGraph}
      // Resolving marks the changes as saved; rejecting keeps them pending.
      onSubmit={(changes: Changes) => save(changes.additions, changes.deletions)}
    />
  );
}
```

The manager imports the renderer's stylesheet itself.

## Props

| Prop           | Type                                             | Description                                                                                                                                                                                           |
| -------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dataModelIRI` | `NamedNode`                                      | The data model's graph. This is the graph that gets edited.                                                                                                                                           |
| `loadGraph`    | `LoadGraph`                                      | Loads a graph by IRI: `(graph) => Promise<{ quads, prefixes }>`. Each quad must have `graph` as its graph. Used for the model and its imports.                                                        |
| `onSubmit`     | `(changes: Changes) => void \| Promise<unknown>` | Shows a save button with the number of pending changes, and is called with them when it is pressed. Return a promise to have the changes marked saved when it resolves; otherwise call `markSaved()`. |
| `ref`          | `Ref<ShaclManagerHandle>`                        | For a host that asks for the changes itself. See below.                                                                                                                                               |
| `languages`    | `BCP47[]`                                        | The interface languages, most preferred first. Defaults to the browser's.                                                                                                                             |
| `fallback`     | `ReactNode`                                      | Shown while the model loads.                                                                                                                                                                          |

## Changes

Edits change the manager's copy of the data model; nothing is written anywhere until the host
saves them. The changes are the additions and deletions in the data model's own graph since it
was loaded or last saved, as `{ additions: Quad[]; deletions: Quad[] }`, every quad in the graph
`dataModelIRI`. They stay pending until the host confirms they were saved, so a failed save
loses nothing.

There are two ways to get them. With `onSubmit`, the manager shows a save button. Without it, or
alongside it, a ref gives the host its own control:

```tsx
const manager = useRef<ShaclManagerHandle>(null);

<ShaclManager ref={manager} dataModelIRI={iri} loadGraph={loadGraph} />;

async function save() {
  const { additions, deletions } = manager.current!.getChanges();
  await store.update(additions, deletions);
  manager.current!.markSaved();
}
```

## Imports and the cache

Imported graphs are usually published standards, which are large and rarely change. The manager
keeps them in IndexedDB, so a reload doesn't fetch them again. An import that fails is remembered
for a day. The data model's own graph is always loaded fresh. Call `clearImportCache()` to fetch
every import again, for example after a standard published a new version.
