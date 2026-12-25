# SPARQL editor

A SPARQL 1.2 editor for React, on [CodeMirror](https://codemirror.net). It completes keywords, variables and prefixes, and with your data the graphs, subjects, predicates and values that fit where you type.

```tsx
import { SparqlEditor } from "@shapething/sparql-editor";
import "@shapething/sparql-editor/style.css";

<SparqlEditor
  value={query}
  onChange={setQuery}
  onRun={run}
  prefixes={{ ex: "http://example.org/" }}
  suggest={async ({ position, text, about, predicate, graphs, signal }) => [
    { term: factory.namedNode("http://example.org/tomato"), label: "Tomato", count: 12 },
  ]}
/>;
```

- `prefixes`: usable without a `PREFIX` in the query, because what runs the query adds them.
- `knownPrefixes`: more prefixes to write terms with. Picking a term that needs one adds its `PREFIX` to the query.
- `suggest`: gives the terms that fit, best first. The editor shows them as they are.
- `onRun`: Ctrl+Enter or Cmd+Enter.

## What `suggest` is asked

| Field       |                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------ |
| `position`  | `graph`, `subject`, `predicate` or `value`                                                                   |
| `text`      | What is typed of the term, to look for in names and IRIs                                                     |
| `namespace` | The namespace of the prefix that is typed: only terms in it fit                                              |
| `literal`   | A quote is typed: only literals fit                                                                          |
| `about`     | What the query says of the subject: its `iri`, `types`, `properties`, and the properties it is an `objectOf` |
| `predicate` | For a value: the property it is of                                                                           |
| `graphs`    | The graphs the pattern is about, by `GRAPH` or `FROM`                                                        |
| `signal`    | Aborted when something else is typed                                                                         |

The colours are the CSS properties `--st-code-*`, `--st-color-border` and `--st-primary-color`.
