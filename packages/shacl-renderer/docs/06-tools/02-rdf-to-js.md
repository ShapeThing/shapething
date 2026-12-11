---
title: rdfToJs
---

Reads one [resource](https://shapething.com/glossary#resource) from a data graph into a plain
JavaScript object, guided by its shape. The object fits the type
[shaclToType](/documentation/shacl-renderer/tools/shacl-to-type) generates for that shape.

```ts
import { rdfToJs } from "@shapething/shacl-renderer/tools";

const recipe = await rdfToJs({
  shapesGraph,
  dataGraph,
  focusNode: namedNode("https://example.org/recipes/beef-wellington"),
  nodeShapes: [RecipeShape],
  languages: ["en"],
});
// { name: "Beef Wellington", ingredients: [{ name: "Beef", amount: 1 }], ... }
```

| Option        | Default      | Description                                                                                                                                                                                  |
| ------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shapesGraph` | **Required** | The SHACL shapes graph, an `RdfStore`.                                                                                                                                                       |
| `dataGraph`   | **Required** | The data graph to read from, an `RdfStore`.                                                                                                                                                  |
| `focusNode`   | **Required** | The resource to read.                                                                                                                                                                        |
| `nodeShapes`  | **Required** | The node shapes of the resource.                                                                                                                                                             |
| `languages`   | —            | Your languages, most wanted first, such as `["nl", "en"]`. An `rdf:langString` property gets the value in the best one. Without it, the value without a language is used, or else the first. |
| `scoresGraph` | —            | Your own widget scoring rules, as for the renderer.                                                                                                                                          |

## Values

- Literals become a `string`, `number`, `boolean` or `Date`, by their datatype.
- A link to another resource becomes a `string` with its [IRI](https://shapething.com/glossary#iri).
  It is never followed, so two resources that link to each other can't loop.
- A [blank node](https://shapething.com/glossary#blank-node) becomes a nested object, read with
  the shape of its `sh:node`.
- A property without values is left out of the object.
