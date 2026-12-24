---
"@shapething/localstore": minor
---

A folder can have a name for people in its `.config` file (`{ "name": "…" }`), next to its base IRI. Adds `saveConfig()` to write several settings at once; a setting that is `undefined` is removed, the others are kept.
