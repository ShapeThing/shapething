---
"@shapething/shacl-renderer": minor
---

New `st:EmailEditor`: an email address is typed as such, and stored as a `mailto:` link where the property holds IRIs or as text where it holds strings. It is picked by score for `vcard:hasEmail`, `foaf:mbox` and `schema:email`; any other property asks for it with `shui:editor st:EmailEditor`.
