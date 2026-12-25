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
`st:Query` with its text in `sh:select` or `sh:construct`, a folder a `st:Folder`, and either is in a
folder by `dcterms:isPartOf`, changed by dragging it in the tree. A query is edited on its page and
runs there, when the page opens and when its text changes, over every graph of the dataset as it is
saved, or over the graphs it names with `FROM`. It can use the prefixes declared on the graph's own
page (`sh:declare`).

The editor of a query (`@shapething/sparql-editor`) completes the graphs, subjects, predicates and values of
the dataset as it is saved, by what the query says around them: after `?recipe a ka:Recipe ;` the properties
of recipes, by name or IRI. For a folder these come from the data, the shapes and the ontologies. For a
SPARQL endpoint they come from queries, so from the data alone. Picking a term adds the `PREFIX` it needs.

In a query `st:label(?thing)` is what a thing is called: by the `shui:LabelRole` of the shapes for it, as
on its own page, in the content language of the toolbar. The app adds it to its own SPARQL engine, so it
works for a folder and not for a SPARQL endpoint, which runs the query itself.

A visualisation is in the same folders: a `st:BarChart`, `st:TimeSeries`, `st:Matrix`, `st:Calendar`
or `st:Table`, with one or more `st:series`. A series is a `st:query` and which column of its result goes where, such as
`st:labelColumn "name"`. A query is a `sh:select` or a `sh:construct`. The columns of a SELECT query are its
variables. Those of a CONSTRUCT query are the predicates of what it makes, with a row for each subject,
and `rdf:subject` for the subject itself: `st:valueColumn gst:guests`. A subject with several values for two
of the columns a visualisation draws is an error: nothing says which values belong together.

What a visualisation needs is in the shape of its series, in `visualisations.ttl`: a property shape for
each column, with the kinds of values it takes in `st:columnKind`, the best first (`st:Text`, `st:Number`,
`st:Date`, `st:Day`, `st:Geo`, `st:Thing`), the role it looks for in `st:columnRole`, and `st:namesColumn` when it
names the things of another column. The kinds of query it takes are in `st:queryForm`. The
`st:VisualisationEditor` widget makes its form from that, so another visualisation only needs a shape and
a component that draws it.

A table has any number of columns, so those are a list: `st:columns ( [ st:column "name" ; rdfs:label "Name" ] )`,
in the order they are shown, each with a heading if it needs another one than the query gives it. It has a
widget of its own, `st:TableEditor`, that lists the columns of the query to check, drag and name. A query that
is picked starts with all of them, except the names of things that are a column themselves.

Picking a query fills in the columns. The editor runs the query, finds the predicates each column comes
from in its text, and looks up the roles these have in the shapes of the dataset: a column that comes from
a property with the `shui:LabelRole` goes where a label is asked for. Without a role the kind of its values
decides. What it fills in is saved and can be changed; the visualisation itself guesses nothing. When the
query has changed since, the form fills in another column for each one the result no longer has, and says so. Below it
the form shows a preview, drawn as on the page from what is in the form (`PreviewContext`). The page itself
shows a visualisation through a view shape (`st:viewOf`), with what it is drawn from in closed details.

A thing a visualisation draws is called what `st:label` would say, also when its query has no name for it. At
a SPARQL endpoint, where the shapes are not read, that is by common properties such as `rdfs:label` and
`skos:prefLabel` (`commonLabels`). A date is written as in the language of the interface.

- A bar chart draws a bar for each row. Rows of several series with the same label are together.
- A time series draws a line for each series, or one for each value of the `st:lineColumn`. The time can be
  a year, a month, a date or a date with a time.
- A matrix has a number for each pair of two things, tinted by size. The rows are in the order of the
  query, the columns by name, or by time when they are dates.
- A calendar has an event for each row, which links to the page of its `st:thingColumn`. The renderer's
  calendar draws it. It opens at the next event when there are none this month.
- A table has a row for each row of a SELECT query, or for each subject of a CONSTRUCT query, with all
  values of a predicate in one cell. The renderer's table draws it, so the viewer of a value follows from
  what it is, and a heading sorts.

The view is kept in the URL hash, so a page can be linked to and survives a reload, for example
`#/shapes/managed/shape/ex:PersonShape/properties`. An IRI appears as a prefixed name when one of
the model's prefixes fits. A blank node appears as `_:` followed by a hash of its content, because
its label changes on every load.
