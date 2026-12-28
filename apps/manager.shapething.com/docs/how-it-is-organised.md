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

The Graph button in the sidebar draws what the sidebar's filters leave of its tree as a graph, in place of
the page. A box in it leads to the page of what it stands for, and the button again to the page that was open.

A data graph no shape describes, such as one of only names, has nothing to list and so no sidebar. Its page
has every triple in a table, below what the graph says about itself, to search, edit, add and remove. Every edit is
a change to save at once, without a form to submit. Imported
triples are not in it. A graph that declares no kind and has no class or shape is shown the same way.

The search in the top bar (Ctrl+K) searches the graph that is open, or all graphs with the
switch beside the field. On the dataset's page it always searches all graphs, as they are saved: their names, and every named thing in them by its IRI and its texts in any language. A thing in
several graphs is found once, and opens in the one that says what it is.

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

A visualisation is in the same folders: a `st:BarChart`, `st:TimeSeries`, `st:Matrix`, `st:Calendar`,
`st:Timeline`, `st:Map`, `st:Gallery`, `st:Network` or `st:Table`, with one or more `st:series`. A series is a `st:query` and which column of its result goes where, such as
`st:labelColumn "name"`. A query is a `sh:select` or a `sh:construct`. The columns of a SELECT query are its
variables. Those of a CONSTRUCT query are the predicates of what it makes, with a row for each subject,
and `rdf:subject` for the subject itself: `st:valueColumn gst:guests`. A subject with several values for two
of the columns a visualisation draws is an error: nothing says which values belong together.

What a visualisation needs is in the shape of its series, in `visualisations.ttl`: a property shape for
each column, with the kinds of values it takes in `st:columnKind`, the best first (`st:Text`, `st:Number`,
`st:Date`, `st:Day`, `st:Geo`, `st:Color`, `st:Icon`, `st:Image`, `st:Thing`), the role it looks for in `st:columnRole`, and `st:namesColumn` when it
names the things of another column. The kinds of query it takes are in `st:queryForm`. The
`st:VisualisationEditor` widget makes its form from that, so another visualisation only needs a shape and
a component that draws it.

A table has any number of columns, so those are a list, in the order they are shown:
`st:columns ( [ rdfs:label "Name" ; st:binding [ st:query viz:chefs ; st:column "name" ] ] )`. Each has a heading
if it needs another one than the query gives it, and a `st:binding` for each query that fills it. The series of
a table can have several `st:query`s, each a SELECT query. They run as one query (`tableQuery.ts`): each is a
subquery of a `UNION`, with its columns renamed to those of the table, so every row of every query is a row
of the table. A `FROM` can't be in a subquery and becomes a `GRAPH` around it, so a query with several of
those is not combined with others. The series can have a `st:mergeOn` with a
`st:binding` for a column of each query, also one the table does not show: rows of different queries with the
same value in those are one row (`mergeRows` in `tableData.ts`). Rows of one query are never merged with each other. A table has a widget of its own, `st:TableEditor`. A query that is picked
there fills the columns another query fills with a column of the same name, and adds one for each that is
left, except the names of things that are a column themselves.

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
- A timeline has a bar for each row, from its `st:startColumn` to the end of its `st:endColumn`: a year goes on to
  the end of it. A row without an end goes on until today; without an `st:endColumn` a bar is as long as
  its start is precise. The rows with the same `st:laneColumn` are together, in the order of time.
- A map has a place for each row with a WKT or GeoJSON literal in its `st:geoColumn`: a point, a line or an
  area. `st:labelColumn` and `st:descriptionColumn` are what it says, `st:colorColumn` its colour,
  `st:iconColumn` and `st:depictionColumn` what a point has in its marker, and `st:thingColumn` the page it
  links to. With a `st:typeColumn`, places of one type that are close together are one marker with their
  number, which zooms in on them (`st:mapCluster`). A colour is a node as `st:ColorEditor` writes it (`st:hue`, `st:saturation`, `st:lightness`), or a
  CSS colour as text. A SELECT query at a SPARQL endpoint can't bring what is in such a node, so there it has
  to be a text, or a CONSTRUCT query that makes the node. The renderer's `st:MapViewer` draws it, by the roles
  in `mapPlaces.ttl`.
- A gallery has a card for each row: a picture, a label, a type and a description, which opens the page of its
  `st:thingColumn`. The renderer's list draws it, by the shape in `galleryCards.ttl`.
- A network has a line for each row, from its `st:fromColumn` to its `st:toColumn`, with the `st:relationColumn`
  on it. All rows about the same two things share a line. The view of the sidebar's graph draws it
  (`GraphView`). One of more than 150 things or 300 lines is not drawn.
- A table has a row for each row of its queries, those of one below those of another, or merged. The renderer's table draws it, so the viewer of a value follows from
  what it is, and a heading sorts.

The page of a folder lists what is in it, as a table or as a grid of cards (`FolderContents`). Which of the
two is remembered in the browser, for all folders of the graph.

The classes the manager knows by itself, such as a node shape, an OWL class or a bar chart, are explained in a
fly-out at the right of the page (`AboutFlyOut`), with a list of them beside the text: what it is and what you
can do with it, and for those of a W3C standard also an example, a little history and their place among the
standards. OWL and SHACL themselves have a page too, first in their group. The type in the heading of a page opens it. It is a parameter of the page it is over, such as
`#/?about=node-shape`, so Back closes it. They are in `about/topics.ts`, their texts in `l10n/ftl/about.*.ftl`. What a
visualisation needs from a query is read from the shape of its form.

A dataset has two pages besides the list of its graphs: how they depend on each other (`view=dependencies`), and
a query over all of them that is not saved (`view=query`), with its results beside it. The query is in the URL
once it is run, and only runs when asked, as the link can be someone else's.

The view is kept in the URL hash, so a page can be linked to and survives a reload, for example
`#/shapes/managed/shape/ex:PersonShape/properties`. An IRI appears as a prefixed name when one of
the model's prefixes fits. A blank node appears as `_:` followed by a hash of its content, because
its label changes on every load.
