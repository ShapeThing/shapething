---
title: buildOntology
---

Returns the ShapeThing ontology (`http://shapething.com/`) as Turtle: the terms of ShapeThing, such
as `st:suggestedValues`, and a term for each widget of the renderer, with its category and what
the widget says about itself.

```ts
import { buildOntology } from "@shapething/shacl-renderer/tools";

const turtle = await buildOntology();
```

It takes no options. Every term has `rdfs:isDefinedBy st:`. The widget scores and the shapes they
test against are left out, as they are internal to choosing a widget.

shapething.com builds its [ontology page](/ontology) and its `index.ttl` with it.
