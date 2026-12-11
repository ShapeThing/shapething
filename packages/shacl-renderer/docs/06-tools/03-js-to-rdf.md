---
title: jsToRdf
---

Writes a plain JavaScript object into a data graph as RDF, guided by its shape. It takes the same
object [rdfToJs](/documentation/shacl-renderer/tools/rdf-to-js) returns, of the type
[shaclToType](/documentation/shacl-renderer/tools/shacl-to-type) generates.

```ts
import { jsToRdf } from "@shapething/shacl-renderer/tools";

const dataGraph = jsToRdf({
  shapesGraph,
  focusNode: namedNode("https://example.org/recipes/pancakes"),
  nodeShapes: [RecipeShape],
  data: { name: "Pancakes", ingredients: [{ name: "Flour", amount: 250 }] },
  contentLanguage: "en",
});
```

It returns the data graph it wrote into.

| Option            | Default        | Description                                                                                               |
| ----------------- | -------------- | --------------------------------------------------------------------------------------------------------- |
| `shapesGraph`     | **Required**   | The SHACL shapes graph, an `RdfStore`.                                                                    |
| `focusNode`       | **Required**   | The resource to write.                                                                                    |
| `nodeShapes`      | **Required**   | The node shapes of the resource.                                                                          |
| `data`            | **Required**   | The object to write.                                                                                      |
| `dataGraph`       | An empty graph | The data graph to write into. It is changed in place, so give an existing one to update a resource in it. |
| `contentLanguage` | —              | The language of the strings in `data`. Needed when `data` has a value for an `rdf:langString` property.   |
| `scoresGraph`     | —              | Your own widget scoring rules, as for the renderer.                                                       |

The shape decides what each value becomes: a literal of its `sh:datatype`, an
[IRI](https://shapething.com/glossary#iri), or a [blank node](https://shapething.com/glossary#blank-node)
for a nested object. Property paths other than a plain predicate, such as sequence and inverse
paths, are written as well.
