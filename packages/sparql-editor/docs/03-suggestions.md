---
title: Suggesting from your data
---

Without `suggest`, the editor only knows SPARQL and a few terms of well-known vocabularies. With it, the editor asks you which terms fit at the cursor. You look them up, in a store or at an endpoint, and return the best ones first:

```tsx
import { SparqlEditor, type Suggest } from "@shapething/sparql-editor";

const suggest: Suggest = async ({ position, text, about, signal }) => {
  if (position !== "predicate") return [];
  const properties = await findProperties({ text, types: about.types, signal });
  return properties.map(({ iri, label, count }) => ({
    term: factory.namedNode(iri),
    label,
    count,
  }));
};

<SparqlEditor value={query} onChange={setQuery} suggest={suggest} />;
```

`findProperties` is yours to write. The editor shows what you return as it is: it does not filter or sort it.

## The request

Take this query, with the cursor at `|`:

```sparql
SELECT * WHERE {
  ?recipe a schema:Recipe ;
    schema:author ju|
}
```

The editor then asks for a `value` of `schema:author`, with the text `ju`, about something of the type `schema:Recipe`.

| Field       | Type          | Description                                                                                           |
| ----------- | ------------- | ----------------------------------------------------------------------------------------------------- |
| `position`  | `string`      | What is typed: a `graph`, `subject`, `predicate` or `value`.                                          |
| `text`      | `string`      | What is typed of the term so far, to look for in names and IRIs. Of `schema:au` that is `au`.         |
| `namespace` | `string`      | The namespace of the prefix that is typed. Only terms in it fit.                                      |
| `literal`   | `boolean`     | `true` after a quote: only literals fit.                                                              |
| `about`     | `object`      | What the query says about the subject, see below.                                                     |
| `predicate` | `string`      | For a `value`: the property it is a value of. Left out when that is a variable or a path.             |
| `graphs`    | `string[]`    | The graphs the pattern is about, named with `GRAPH` or `FROM`. Left out when it is about all of them. |
| `signal`    | `AbortSignal` | An `AbortSignal`, aborted when something else is typed. Pass it to `fetch`.                           |

In `about`:

- `iri`: the subject itself, when the query names it,
- `types`: its classes,
- `properties`: the other properties it has in the query,
- `objectOf`: the properties it is a value of.

## A suggestion

| Field         | Default      | Description                                                         |
| ------------- | ------------ | ------------------------------------------------------------------- |
| `term`        | **Required** | An RDF/JS named node or literal.                                    |
| `label`       | —            | What people call it, shown after the term.                          |
| `description` | —            | More about it, shown beside the list when the suggestion is chosen. |
| `count`       | —            | How often it is used, shown as `12×`.                               |

The editor writes the term with a prefix when it has one for it, from the query, `prefixes` or `knownPrefixes`.
