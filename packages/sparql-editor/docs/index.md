---
title: SPARQL editor
order: 3
example: writing-a-query
---

A React component to write SPARQL 1.2 queries in, made with [CodeMirror](https://codemirror.net). It completes keywords, variables and prefixes. Give it a function that looks in your data, and it also completes the graphs, subjects, predicates and values that fit where you type.

```tsx
import { useState } from "react";
import { SparqlEditor } from "@shapething/sparql-editor";
import "@shapething/sparql-editor/style.css";

export function QueryForm({ run }: { run: (query: string) => void }) {
  const [query, setQuery] = useState("SELECT * WHERE { ?recipe a schema:Recipe }");
  return (
    <SparqlEditor
      value={query}
      onChange={setQuery}
      onRun={run}
      knownPrefixes={{ schema: "http://schema.org/" }}
    />
  );
}
```

While you type, the editor:

- marks the first problem in the query, such as a prefix that is not declared,
- explains a keyword when you hover it, with an example and a link to the specification,
- keeps the indentation of the line before, one step deeper after an open bracket.

Pages:

- [Install](/documentation/sparql-editor/install)
- [Usage](/documentation/sparql-editor/usage): the props, the keys and the colours
- [Suggesting from your data](/documentation/sparql-editor/suggestions): write a `suggest` function

[Typed SPARQL](/documentation/typed-sparql) goes well with it: that one gives the queries in your code TypeScript types.
