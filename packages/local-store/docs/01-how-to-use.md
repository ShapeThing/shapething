---
title: How to use
---

```TypeScript

import { LocalStore } from '@shapething/localstore'
import { QueryEngine } from '@comunica/query-sparql'

const store = new LocalStore({ baseUri: new URL('http://example.org/') })
const engine = new QueryEngine()
await engine.queryQuads(
    `construct { ?s ?p ?o } where {
        { graph <http://example.org/nested/lorem> { ?s ?p ?o } } union
        { graph <https://shapething.com/lorem> { ?s ?p ?o } } union
        { graph <http://example.org/ipsum> { ?s ?p ?o } }
    }`,
    {
      sources: [store]
    }
  )
```
