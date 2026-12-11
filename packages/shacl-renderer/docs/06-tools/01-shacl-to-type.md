---
title: shaclToType
---

Generates a TypeScript type for each node shape, as source code.

```ts
import { shaclToType } from "@shapething/shacl-renderer/tools";

const types = shaclToType({ shapesGraph, nodeShapes: [RecipeShape, ChefShape] });
const recipeType = types.get("RecipeShape");
// export type RecipeShape = {
//   name: string;
//   ingredients?: { name: string; amount?: number }[];
//   ...
// };
```

It returns a `Map` from the name of each shape to its `export type` declaration.

| Option        | Default              | Description                                         |
| ------------- | -------------------- | --------------------------------------------------- |
| `shapesGraph` | **Required**         | The SHACL shapes graph, an `RdfStore`.              |
| `nodeShapes`  | Every `sh:NodeShape` | The IRIs of the node shapes to generate a type for. |

## Names

The name of a type or property is, in this order: its `sh:codeIdentifier`, the local name of its
`sh:path` (for a property), its English `sh:name`, or the local name of the shape. A name that is
not a valid TypeScript name, such as "Ontology property", is written in PascalCase:
`OntologyProperty`.

## Types

- A property is optional unless its `sh:minCount` is 1 or more.
- A property with an `sh:maxCount` above 1, or without one, is an array.
- An `rdf:langString` property is always a single `string`: one language is picked when the data is
  read, see [rdfToJs](/documentation/shacl-renderer/tools/rdf-to-js).
- `sh:datatype` decides the type: `string`, `number`, `boolean` or `Date`. A list of datatypes
  becomes a union, such as `number | string`.
- A property with `sh:node` is a nested object with the properties of that shape.
- A property with `sh:memberShape` is an array of its members; `sh:minListLength` decides whether
  it is required.
- `sh:or` and `sh:xone` become a union of their branches.
- A link to another resource, such as `sh:class` without `sh:node`, is a `string` with its
  [IRI](https://shapething.com/glossary#iri).
