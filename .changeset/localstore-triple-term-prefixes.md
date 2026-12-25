---
"@shapething/localstore": patch
---

Files with reifiers (RDF 1.2) are saved as they were: triple terms are written as `<<( … )>>`, and a blank node that only says something about one statement behind it, as `{| … |}`. The Turtle writer, a patched `@jeswr/pretty-turtle`, is now part of the package. The prefixes that are only used inside triple terms are declared too.
