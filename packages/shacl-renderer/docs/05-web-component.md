---
title: Web component
---

For pages that don't use React themselves, a `<shacl-renderer>` custom element is also
available. You still need to load the stylesheet and install `react`/`react-dom`, because the
element uses them internally.

```html
<link rel="stylesheet" href="/node_modules/@shapething/shacl-renderer/dist/style.css" />
<script type="module">
  import "@shapething/shacl-renderer/webcomponent";
</script>

<shacl-renderer
  shapes="/shapes.ttl"
  data="/alice.ttl"
  focus-node="https://example.org/people/alice"
  node-shapes="https://example.org/shapes#PersonShape"
  mode="edit"
></shacl-renderer>
```

Attributes cover the string and boolean settings. Anything else (pre-parsed stores, custom
widgets, preprocessors, locale loaders) goes through the element's `environment` JavaScript
property. Submitting dispatches a `shacl-submit` `CustomEvent` whose `detail` is the
`SubmitResult`.
