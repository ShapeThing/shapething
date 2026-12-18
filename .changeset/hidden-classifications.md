---
"@shapething/shacl-renderer": minor
---

`Environment.hiddenClassifications` leaves given classification values out of every value display's `shui:ClassificationRole` chips (and `visibleClassifications` applies the same rule for a host's own chips). An embedder whose whole context is a single concept scheme passes it, so the `skos:inScheme` chip that would repeat on every value is not shown, while memberships of other schemes still are.
