---
title: How it is organised
---

The manager has two perspectives, each split into two origins:

|          | Shapes (SHACL)                                  | Knowledge (OWL, RDFS)                                           |
| -------- | ----------------------------------------------- | --------------------------------------------------------------- |
| Managed  | Shapes in the model's own graph. Can be edited. | Classes and properties in the model's own graph. Can be edited. |
| Imported | Shapes from `owl:imports`. Read-only.           | Classes and properties from `owl:imports`. Read-only.           |

Each origin opens on a page that explains it. A shape, class or property group has its own page.
It has tabs for what is said about it (Meta), its property shapes, its SPARQL constraints and its
SHACL rules.

The view is kept in the URL hash, so a page can be linked to and survives a reload, for example
`#/shapes/managed/shape/ex:PersonShape/properties`. An IRI appears as a prefixed name when one of
the model's prefixes fits. A blank node appears as `_:` followed by a hash of its content, because
its label changes on every load.
