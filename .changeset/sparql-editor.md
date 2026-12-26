---
"@shapething/sparql-editor": minor
"@shapething/shacl-renderer": patch
---

The SPARQL editor is a package of its own, `@shapething/sparql-editor`, which `st:SparqlEditor` uses. It accepts SPARQL 1.2 (`<<( … )>>`, `{| … |}`), a completed variable no longer gets a second question mark, and with a `suggest` function it completes the graphs, subjects, predicates and values of your data. A new line follows the indentation of the one before it, one deeper after an open bracket.
