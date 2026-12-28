---
title: Usage
---

`SparqlEditor` shows the query you pass as `value` and calls `onChange` with every change. The editor does not run queries itself: `onRun` tells you when someone wants to.

## Props

| Prop            | Default      | Description                                                                                          |
| --------------- | ------------ | ---------------------------------------------------------------------------------------------------- |
| `value`         | **Required** | The query. A new value from outside replaces the text, except while someone is typing in the editor. |
| `onChange`      | —            | Called with the query on every change.                                                               |
| `onBlur`        | —            | Called with the query when the editor loses focus.                                                   |
| `onRun`         | —            | Called with the query on Ctrl+Enter or Cmd+Enter.                                                    |
| `prefixes`      | `{}`         | Prefixes the query can use without declaring them, because what runs the query adds them.            |
| `knownPrefixes` | `{}`         | More prefixes to write terms with. Picking a term that needs one adds its `PREFIX` to the query.     |
| `suggest`       | —            | Finds terms in your data, see [Suggesting from your data](/documentation/sparql-editor/suggestions). |
| `labelledBy`    | —            | The `id` of the element that labels the editor, for screen readers.                                  |
| `autoFocus`     | `false`      | Puts the cursor in the editor when it appears.                                                       |

Both kinds of prefixes are objects from prefix to namespace:

```tsx
<SparqlEditor
  value={query}
  prefixes={{ schema: "http://schema.org/" }}
  knownPrefixes={{ skos: "http://www.w3.org/2004/02/skos/core#" }}
/>
```

Use `prefixes` only when you add the declarations before you run the query. The editor does not mark them as missing.

## Keys

| Key                       |                                                          |
| ------------------------- | -------------------------------------------------------- |
| Ctrl+Space                | Show the completions                                     |
| Ctrl+Enter, Cmd+Enter     | Run the query, with `onRun`                              |
| Ctrl+Shift+F, Cmd+Shift+F | Format the query. One with SPARQL 1.2 syntax stays as is |
| Tab, Shift+Tab            | Indent more or less                                      |

Tab indents, so it does not leave the editor. Press Escape first, then Tab, to move on with the keyboard.

## Colours

Set these CSS properties on the editor or on an element around it:

| Property                                                                                                                                         |                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| `--st-code-background`, `--st-code-text`                                                                                                         | The editor itself                   |
| `--st-code-keyword`, `--st-code-variable`, `--st-code-iri`, `--st-code-string`, `--st-code-number`, `--st-code-punctuation`, `--st-code-comment` | The parts of a query                |
| `--st-color-border`, `--st-primary-color`                                                                                                        | The border, and the focus around it |

They are the ones of the [SHACL renderer](/documentation/shacl-renderer), so in an app that uses both, the editor looks the same as the forms.
