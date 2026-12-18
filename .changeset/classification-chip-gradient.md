---
"@shapething/shacl-renderer": minor
---

Exports two building blocks for a host that shows its own `shui:ClassificationRole` chips, so they look and read identically to the renderer's: `ClassificationChip` (with its `Classification` type), the one chip component every value display shares, and `stringToGradient`, the stable per-string gradient it is tinted by (its hue from the string's SHA-256). `ClassificationChip` (and `ValueChip`/`ClassificationChips`) take a new `iriLink` option, false to draw a NamedNode's link icon as a plain, non-interactive mark — for a chip inside a host's own link, such as the SHACL manager's hierarchy tree rows, where a nested `<a>` would be invalid.
