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

A graph says what it is with its own `rdf:type`, and that decides which side of it the sidebar
shows: the data model (its classes and shapes, in the perspectives above) for an `owl:Ontology` or
a `sh:ShapesGraph`, the data (the resources its shapes describe) for a `sh:DataGraph`. A graph that
is both at once has both sides, and tabs at the top of the sidebar switch between them. Which side
was last open is remembered per graph.

A metadata graph describes the dataset itself: it says that the dataset's base IRI is a
`dcat:Dataset`, with a title, a description, a publisher and so on in DCAT. The dataset's page shows it
at the top, with its title as the dataset's name, and edits it there: the first edit makes the graph,
`metadata`. A `dcat:Dataset` with any other IRI is data, such as in a graph that holds a catalogue.

A visualisations graph (`st:VisualisationGraph`) holds saved queries in folders, and is no other type
at the same time. The manager brings the shapes for it, so it needs no shapes graph. A query is a
`st:Query` with its text in `sh:select`, a folder a `st:Folder`, and either is in a
folder by `dcterms:isPartOf`, changed by dragging it in the tree. A query is edited on its page and
runs there, when the page opens and when its text changes, over every graph of the dataset as it is
saved, or over the graphs it names with `FROM`. It can use the prefixes declared on the graph's own
page (`sh:declare`).

In a query `st:label(?thing)` is what a thing is called: by the `shui:LabelRole` of the shapes for it, as
on its own page, in the content language of the toolbar. The app adds it to its own SPARQL engine, so it
works for a folder and not for a SPARQL endpoint, which runs the query itself.

A chart is a `st:BarChart` in the same folders, with one or more `st:series`: each a `st:query`, and
optionally the `st:labelColumn` and `st:valueColumn` of its result to draw. Without those it takes the
first column with text and the first with numbers. Rows of several series with the same label are
drawn together.

A matrix is a `st:Matrix` of one `st:query`, with a number for each pair of two things: a row for each
in the `st:rowColumn`, a column for each in the `st:columnColumn`, and the `st:valueColumn` in the
cells, tinted by size. The rows are in the order of the query, the columns by name. A thing is named by
the column that ends in `Label`, such as `?recipeLabel` for `?recipe`, and links to its page.

A calendar is a `st:Calendar` of one `st:query`: an event for each row, named by the `st:eventColumn` as in
a matrix, on the date or time in the `st:startColumn`, until the one in the `st:endColumn`. The renderer's
calendar draws it. It opens at the next event when there are none this month.

The view is kept in the URL hash, so a page can be linked to and survives a reload, for example
`#/shapes/managed/shape/ex:PersonShape/properties`. An IRI appears as a prefixed name when one of
the model's prefixes fits. A blank node appears as `_:` followed by a hash of its content, because
its label changes on every load.
