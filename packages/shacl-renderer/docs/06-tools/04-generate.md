---
title: generate
---

Generates fake data that conforms to a shape and writes it into a data graph, for fixtures, tests
and demos. It uses [Faker](https://fakerjs.dev/).

```ts
import { generate } from "@shapething/shacl-renderer/tools";

const dataGraph = await generate({
  shapesGraph,
  dataGraph: chefs,
  focusNode: namedNode("https://example.org/recipes/generated"),
  nodeShapes: [RecipeShape],
  seed: 42,
});
```

It returns the data graph it wrote into.

| Option            | Default        | Description                                                                                                      |
| ----------------- | -------------- | ---------------------------------------------------------------------------------------------------------------- |
| `shapesGraph`     | **Required**   | The SHACL shapes graph, an `RdfStore`.                                                                           |
| `focusNode`       | **Required**   | The resource to generate.                                                                                        |
| `nodeShapes`      | **Required**   | The node shapes of the resource.                                                                                 |
| `dataGraph`       | An empty graph | The data graph to write into. Its existing resources can be picked for links, such as the chef of a recipe.      |
| `seed`            | —              | The same seed gives the same data, for stable fixtures and snapshots. Without it, the data is new on every call. |
| `contentLanguage` | `"en"`         | The language of generated `rdf:langString` values.                                                               |

## Values

Each property gets, in this order:

1. its `sh:hasValue`,
2. a new nested resource, when it has `sh:node`,
3. a random pick from its `sh:in`,
4. the value of its `faker:generator`, see below,
5. a random pick from its `st:suggestedValues` (its bundles left out),
6. a value that fits its `sh:datatype`, with a guess from the name of the property: a property
   called `email` gets an email address.

A link to another resource, `sh:class` without `sh:node`, can't be made up. It gets a resource
from the `shui:searchQuery` of the property, or else an existing instance of the class in
`dataGraph`. Without either, it stays empty.

## faker:generator

Pick a Faker function for a property with `faker:generator`, using the prefix
`faker: <https://fakerjs.dev/>`:

```turtle
ex:country sh:path ex:country ;
  faker:generator faker:location.country .
```

A list mixes Faker functions and text into one string:

```turtle
ex:address sh:path ex:address ;
  faker:generator ( faker:location.street " " faker:location.city ) .
```
