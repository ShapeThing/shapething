## General

loading = Loading…
close =
    .aria-label = Close
cancel = Cancel
save = Save
create = Create
close-button = Close
dialog-discard-title = Discard your changes?
dialog-discard-text = What you filled in here has not been saved.
dialog-discard = Discard
dialog-keep-editing = Keep editing
edit = Edit
delete = Delete
more-actions =
    .aria-label = More actions
    .title = More actions
blank-node = (blank node)
not-found-title = Page not found
not-found-term = This graph and what it imports say nothing (anymore) about:
not-found-page = There is nothing (anymore) at this address.
not-found-start = To the graph’s start page
breadcrumb =
    .aria-label = Breadcrumb

## The data model

data-model = Data model
sidebar-collapse =
    .aria-label = Hide the sidebar
    .title = Hide the sidebar
sidebar-expand =
    .aria-label = Show the sidebar
    .title = Show the sidebar
named-graph = Named graph
graph-kind-knowledge = Knowledge
graph-kind-shapes = Shapes
graph-kind-data = Data
graph-kind-metadata = Metadata
graph-kind-visualisations = Visualisations
named-graph-dataset-graphs = Graphs in this dataset
data-sidebar-title = Data
sidebar-resources = Resources
start-browsing = Start browsing
sidebar-queries = Queries and charts
facets-title = Filters
facets-clear =
    .aria-label = Clear filters ({ $count })
    .title = Clear filters
facets-move-above =
    .aria-label = Show the filters above the resources
    .title = Show the filters above the resources
facets-move-column =
    .aria-label = Show the filters in a column of their own
    .title = Show the filters in a column of their own
data-sidebar-no-shapes = No shapes graph describes this data. Link one with sh:dataGraph in a data model, or with sh:shapesGraph here.
data-sidebar-no-hierarchy = The shapes graph has no shape for this data: give a node shape a target class, such as sh:targetClass skos:Concept.
hierarchy-expand =
    .aria-label = Show what is below
hierarchy-collapse =
    .aria-label = Hide what is below
hierarchy-failed = Could not load this level.
hierarchy-graph-too-many = Too many resources to draw ({ $count }). Narrow them with the filters above.
data-model-loading = Loading the data model…

## Perspectives and origins

perspective =
    .aria-label = Perspective
perspective-shapes = Shapes
perspective-knowledge = Knowledge
origin-managed = Managed
origin-imported = Imported

## The sides of a graph that is a data model and a data graph at once

graph-lens =
    .aria-label = Which side of the graph
lens-data-model = Model
lens-data = Data

## Kinds of node

kind-graph = Graph
kind-class = Class
kind-shape = Shape
kind-group = Property group
kind-class-and-shape = Class and shape
kind-property = Property
kind-query = Query
kind-bar-chart = Bar chart
kind-time-series = Time series
kind-matrix = Matrix
kind-calendar = Calendar
kind-timeline = Timeline
kind-map = Map
kind-gallery = Gallery
kind-network = Network
kind-table = Table
kind-folder = Folder
kind-rule = Rule
kind-individual = Individual
kind-resource = Resource
# What the classes and the shapes in the tooltip of a resource's chip are, before their names.
described-by-knowledge = Knowledge:
described-by-shapes = { $count ->
    [one] Shape:
   *[other] Shapes:
}
# The tooltip of a shape in the heading of a resource it describes.
described-by-shape = Described by the shape { $shape }
described-by-shape-in = Described by the shape { $shape } in { $graph }

## Search

search-open =
    .aria-label = Search the data model (Ctrl+K)
    .title = Search the data model (Ctrl+K)
search-open-data =
    .aria-label = Search the data graph (Ctrl+K)
    .title = Search the data graph (Ctrl+K)
search-open-dataset =
    .aria-label = Search all graphs (Ctrl+K)
    .title = Search all graphs (Ctrl+K)
search-input =
    .placeholder = Search classes, shapes and more
    .aria-label = Search the data model
search-input-data =
    .placeholder = Search resources and more
    .aria-label = Search the data graph
search-input-dataset =
    .placeholder = Search graphs and what is in them
    .aria-label = Search all graphs
search-everywhere = Search whole dataset
kind-explanation = Explanation
search-in = in { $shape }
search-hint-move = to move
search-hint-open = to open
search-hint-close = to close
search-no-match = Nothing matches “{ $query }”.

## Create buttons

new = New
new-title = What do you want to make?
new-of-class = New { $name }
new-class-description = A kind of thing, such as a person or a recipe.
new-shape-description = What the data about a thing has to look like, and its form.
new-property-description = A field of the shape, with its constraints.
new-group-description = A heading to put properties of the shape under.
new-folder-description = Keeps queries and charts together.
new-query-description = A saved SPARQL query, SELECT or CONSTRUCT, with its results.
new-bar-chart-description = A number for each thing, from one or more queries.
new-time-series-description = Numbers over time as lines, from one or more queries.
new-matrix-description = A number for each pair of two things, such as recipes and allergens.
new-calendar-description = Events on their day, by a query with dates.
new-timeline-description = Periods as bars from start to end, by a query with dates or years.
new-map-description = Places on a map, by a query with coordinates.
new-gallery-description = Cards with a picture and a text, by a query.
new-network-description = Things with lines between them, by a query that links two in each row.
new-table-description = The rows of one or more queries, in the columns you choose.
new-class = New class
new-shape = New shape
folder-move =
    .aria-label = Move { $label }
    .title = Drag to another folder
folder-move-top = Drop here to take it out of its folder
folder-contents = In this folder
folder-as-table =
    .aria-label = Show as a table
    .title = Show as a table
folder-as-grid =
    .aria-label = Show as a grid
    .title = Show as a grid
folder-name = Name
folder-type = Type
folder-description = Description
folder-empty = Nothing in this folder yet.
new-folder = New folder
new-group = New group
property-tree-move =
    .aria-label = Move { $label }
    .title = Drag to move: up or down to reorder, sideways in or out of a group
property-tree-unused-groups = Groups this shape doesn’t use yet: drop a property on one to put it there.
new-property = New property
new-individual = New individual
new-query = New query
new-bar-chart = New bar chart
new-time-series = New time series
new-matrix = New matrix
new-calendar = New calendar
new-timeline = New timeline
new-map = New map
new-gallery = New gallery
new-network = New network
new-table = New table
new-rule = New rule

## Sidebar

sidebar-filter =
    .placeholder = Filter classes and shapes
    .aria-label = Filter classes and shapes
sidebar-show = Show
sidebar-from = From
sidebar-chip-knowledge = Knowledge
    .title = Classes (OWL)
sidebar-chip-shapes = Shapes
    .title = Shapes (SHACL)
sidebar-chip-managed = Managed
    .title = What the data model itself declares
sidebar-chip-imported = Imported
    .title = What the imports declare
term-deprecated = Deprecated
sidebar-status = Status
sidebar-chip-current = Current
    .title = Terms that are not deprecated
sidebar-chip-deprecated = Deprecated
    .title = Terms marked owl:deprecated or with the registry status Deprecated
sidebar-profile = Profile
sidebar-chip-shaped = With shape
    .title = Classes a shape targets, and properties a property shape on one of those constrains
sidebar-chip-unshaped = Without shape
    .title = Classes no shape targets yet, and properties no property shape constrains yet
content-language = Data language
content-language-all = All languages
sidebar-import = Import
sidebar-chips-expand =
    .title = Show all
    .aria-label = Show all
sidebar-chips-collapse =
    .title = Show on one row
    .aria-label = Show on one row
sidebar-prefix = Prefix
sidebar-toggle-all =
    .title = All on or off
sidebar-chip-other-prefix = Other
    .title = IRIs in none of the prefixes' namespaces
sidebar-view-hierarchy = Hierarchy
sidebar-graph =
    .aria-label = Show as a graph
    .title = Show as a graph
triples-title = Triples
sidebar-settings-button =
    .aria-label = Which filters to show
    .title = Which filters to show
sidebar-settings-description = What the sidebar offers, in this browser. A filter that is not shown does not filter either.
property-settings-button =
    .aria-label = Which filters to show
    .title = Which filters to show
property-settings-description = What the property list of a class offers, in this browser. A filter that is not shown does not filter either.
shape-property-settings-description = What the property list of a shape offers, in this browser. A filter that is not shown does not filter either.
filter-settings-filters = Filters
filter-settings-views = Views
filter-setting-show = Show
    .title = Knowledge or Shapes, for a data model with both
filter-setting-from = From
    .title = Managed or imported
filter-setting-profile = Profile
    .title = With or without a shape, for a data model with shapes
filter-setting-imports = Import
    .title = Per import
filter-setting-prefixes = Prefix
    .title = Per prefix
filter-setting-status = Status
    .title = Current or deprecated terms
filter-setting-graph = Graph button
    .title = The data model as a graph, in place of the page
graph-zoom-in =
    .title = Zoom in
    .aria-label = Zoom in
graph-zoom-out =
    .title = Zoom out
    .aria-label = Zoom out
graph-move =
    .title = Drag to move
    .aria-label = Drag to move
graph-open =
    .title = Open
    .aria-label = Open
graph-unpin =
    .title = Back to the automatic layout
    .aria-label = Back to the automatic layout
graph-fit =
    .title = Fit the graph
    .aria-label = Fit the graph
graph-more-properties = { $count } more
graph-fewer-properties = fewer
graph-loose = Not connected in this view
graph-export =
    .title = Export the graph as SVG
    .aria-label = Export the graph as SVG
graph-subclass-of = is a subclass of
graph-targets = targets
graph-operand = is made of
graph-subjects-of = subjects of
graph-objects-of = objects of
graph-subjects-and-objects-of = subjects and objects of
sidebar-classes = Classes
sidebar-shapes = Shapes
sidebar-classes-and-shapes = Classes and shapes
sidebar-no-match = Nothing matches the filter.
sidebar-no-classes = No classes yet.
sidebar-shapes-without-class = Shapes without a class
sidebar-anonymous-classes = Anonymous classes
tree-from = From { $source }
tree-expand-below = <kbd>{ $key }</kbd> + click to expand all
tree-expand-all =
    .aria-label = Expand all
    .title = Expand all
tree-collapse-all =
    .aria-label = Collapse all
    .title = Collapse all

## Resizers

-resize-hint = Drag to resize, double-click to reset
resize-sidebar =
    .aria-label = Resize the sidebar
    .title = { -resize-hint }
resize-facets =
    .aria-label = Resize the filters
    .title = { -resize-hint }
resize-query =
    .aria-label = Width of the query
    .title = { -resize-hint }
resize-list =
    .aria-label = Resize the list
    .title = { -resize-hint }

## Tabs and lists

tab-meta = Meta
tab-properties = Properties
tab-individuals = Individuals
tab-queries = Queries
tab-rules = Rules
properties-empty = No property shapes.
properties-filter =
    .placeholder = Filter properties
    .aria-label = Filter properties
properties-no-match = No properties match “{ $query }”.
queries-empty = No SPARQL-based constraints.
queries-filter =
    .placeholder = Filter queries
    .aria-label = Filter queries
queries-no-match = No queries match “{ $query }”.
rules-empty = No SHACL rules.
rules-filter =
    .placeholder = Filter rules
    .aria-label = Filter rules
rules-no-match = No rules match “{ $query }”.
complex-path = (complex path)
class-properties-loading = Loading properties…
class-properties-empty = No properties with this class as rdfs:domain.
class-properties-inherited = Inherited from <superclass>{ $class }</superclass>
property-count-total = { $count } in all, own and inherited.
property-count-class-own = { $count ->
    [one] One own: its rdfs:domain is this class.
   *[other] { $count } own: their rdfs:domain is this class.
}
property-count-class-inherited = { $count ->
    [one] One inherited: its domain is a superclass, so it applies here too.
   *[other] { $count } inherited: their domain is a superclass, so they apply here too.
}
property-count-shape-own = { $count ->
    [one] One own: the shape's sh:property.
   *[other] { $count } own: the shape's sh:property.
}
property-count-shape-inherited = { $count ->
    [one] One inherited: from a shape of a superclass of the target class, which validates these nodes too. Moving it here moves it there too.
   *[other] { $count } inherited: from shapes of superclasses of the target class, which validate these nodes too. Moving one here moves it there too.
}
class-individuals-loading = Loading individuals…
class-individuals-empty = No individuals of this class.

## Saving

updating = Updating…
saving = Saving…
save-changes = Save graph
changes-pending = { $count ->
    [one] 1 changed item, not saved yet
   *[other] { $count } changed items, not saved yet
}
discard = Discard changes
discard-title = { $count ->
    [one] Discard the changes to 1 item?
   *[other] Discard the changes to { $count } items?
}
discard-description = The graph goes back to how it was last saved. This cannot be undone.

## Editing

edit-title = Edit { $label }
delete-title = Delete { $label }?
delete-description = This removes it from this graph, together with the references to it here. Other graphs that refer to it are not changed.
-blank-node-unreferable = A blank node from an import can't be referred to from the data model.
enable = Enable
    .title = { -blank-node-unreferable }
disable = Disable
    .title = { -blank-node-unreferable }

## Related nodes

related-shapes = Related shapes
related-properties = Related properties
used-in = Used in
also-used-in = Also used in
targeted-class = Targeted class
targeted-class-named = Targeted class: { $label }

## Preview

preview-all = Preview with all matching shapes
preview-shape = Preview
preview-scope-shape = This shape only
preview-scope-form = The whole form
preview-scope-shape-description = A form for its class also has { $count ->
    [one] 1 other shape
   *[other] { $count } other shapes
}:
preview-scope-form-description = As a form for its class shows it: this shape merged with
preview-scope-form-without-description = As a form for its class shows it, without this deactivated shape:
form-link = The whole form
    .title = What a form for its instances shows: these shapes merged
form-chip = Form
form-title = Form for { $label }
form-intro = { $count ->
    [one] A form for a { $label } uses this shape. Its properties below are grouped and ordered as the form shows them; each opens in the shape.
   *[other] A form for a { $label } merges these { $count } shapes. Their properties below are grouped and ordered as the form shows them; each opens in the shape it comes from.
}
form-empty = None of these shapes has properties.
preview-title = Preview of { $label }
preview-view = View
preview-edit = Edit
preview-generating = Generating an example…
preview-error = Could not generate an example: { $error }

## The page an origin opens on


## Turtle

copy-iri =
    .aria-label = Copy IRI
    .title = Copy IRI
turtle = Turtle
turtle-title = { $label } in Turtle
turtle-copy = Copy
turtle-copied = Copied
turtle-download = Download
turtle-error = Could not write the Turtle: { $error }

## Renaming

rename = Rename
    .title = An import says something about it too: renaming it here would split it in two.
rename-title = Rename
rename-label = New IRI
rename-help = A full IRI, or a prefixed name with one of the data model's prefixes.
rename-invalid = This is not an IRI, nor a prefixed name with a known prefix.
rename-taken = This IRI is already used in the data model or its imports.
rename-imported-references = { $count ->
    [one] 1 triple in the imports points to it; it will keep the old IRI.
   *[other] { $count } triples in the imports point to it; they will keep the old IRI.
}

## Specialising

create-shape = Create shape
    .title = Make a shape in the data model that targets this class, with the properties you choose
create-shape-title = Create a shape for { $label }
create-shape-description = Each checked property gets a property shape, with the constraints from the ontology.
create-shape-all = All properties
create-shape-own = Own properties
create-shape-selected = { $selected } of { $total }
create-shape-covered = { $count ->
    [one] 1 property is left out: a shape for this class or a superclass already has it.
   *[other] { $count } properties are left out: a shape for this class or a superclass already has them.
}
create-shape-none = There are no properties to add: this makes a shape without any.
profile-constrained = In the profile: { $shapes }
profile-add = Add to { $shape }, with the constraints from the ontology
profile-add-new = Add to a new shape for { $class }, with the constraints from the ontology
specialise = Specialise
    .title = { -blank-node-unreferable }
specialise-title = Specialise { $label }?
specialise-description = This copies the shape, with its property shapes, queries and rules, into the data model, where you can change it. The original is disabled, so the copy takes its place.
specialise-references = { $count ->
    [one] 1 triple in the imports points to the original. It keeps pointing to it, now disabled: the copy does not apply there.
   *[other] { $count } triples in the imports point to the original. They keep pointing to it, now disabled: the copy does not apply there.
}

## Problems

problem-node-undefined = sh:node points to { $term }, which is not defined anywhere.
problem-group-undefined = sh:group points to { $term }, which is not a property group.
problem-class-undeclared = { $term } is not a class in the data model or its imports.
problem-path-undeclared = { $term } is not a property in the data model or its imports.
problem-path-not-of-class = This property is not one of { $term }'s: its domain is another class.
problem-group-unused = No property shape is in this group.
problem-shape-unused = This shape has no target, and no other shape refers to it.

## Saved queries

query-not-run = Run the query to see what it finds.
query-results = Results
query-results-count = { $count ->
    [one] 1 row
   *[other] { $count } rows
}
query-triples-count = { $count ->
        [one] 1 triple
       *[other] { $count } triples
    }
triple-subject = Subject
triple-predicate = Predicate
triple-object = Object
query-results-more = Show { $count } more
query-text = Query
query-run = Run
    .title = Run the query (Ctrl+Enter)
query-save = Save…
query-save-title = Save the query
query-save-name = Name
query-save-as = Save as
query-save-as-query = Query
query-save-chart-hint = The query is saved, and then you choose what to draw of it.
query-save-in = Save in
query-save-new-graph = A new graph…
query-save-path = Path of the new graph
query-save-path-hint = The graph is created right away, for queries and charts.
query-running = Running…
query-failed = The query failed: { $error }
chart-refresh = Refresh
chart-empty = The queries find nothing.
chart-no-query = There is no query to draw, or one without a text.
chart-not-mapped = Not every column that is needed is chosen. Edit it to choose them.
chart-query-empty = nothing found.
chart-unpaired = { $thing } has several values for both { $one } and { $other }, and nothing says which belong together. Let the CONSTRUCT query make a subject of its own for each pair.
time-series-no-dates = The column for the time has no dates.
time-series-twice = There is more than one value for { $time } on a line. Choose a column under Lines to draw a line for each thing.
time-series-too-many = There are { $count } lines to draw; a time series has at most { $max }.
time-series-time = Time
column-subject = Subject
visualisation-pick-query = Choose a query…
visualisation-no-queries = There are no queries yet
visualisation-query-gone = A query that was deleted
visualisation-query-empty = The query has no text yet.
visualisation-add-query = Add a query
visualisation-remove-query =
    .aria-label = Remove the query
    .title = Remove the query
visualisation-pick-column = Choose a column…
visualisation-no-column = None
visualisation-column = { $column }
visualisation-column-example = { $column } (e.g. { $example })
visualisation-column-subject = Subject (e.g. { $example })
visualisation-column-gone = { $column } (not in the result)
visualisation-column-replaced = Was { $column }, which the query no longer has.
visualisation-preview = Preview
visualisation-nothing-fits = No column of the query has values for this.
chart-no-column = The result has no column “{ $column }”.
chart-no-numbers = The result has no numbers to draw.
matrix-cell-twice = The result has more than one value for “{ $row }” and “{ $column }”.
matrix-too-wide = The result has { $count } columns to draw; a matrix has at most { $max }.
calendar-no-dates = The result has no dates to show.
timeline-no-dates = The column for the start has no dates.
timeline-ongoing = { $start } – now
timeline-backwards = { $count ->
    [one] 1 row is
   *[other] { $count } rows are
} not shown: the end is before the start.
map-no-geo = The column for the place has no WKT or GeoJSON.
map-other-coordinates = { $count ->
    [one] 1 place is
   *[other] { $count } places are
} not shown: the map only knows coordinates in longitude and latitude (WGS 84, CRS84).
map-unread-colors = { $count ->
    [one] 1 colour
   *[other] { $count } colours
} could not be read. A SELECT query at a SPARQL endpoint only gives the node of a colour: let it make a text of it, such as #3b82f6.
network-too-large = The result has { $nodes } things and { $lines } lines to draw; a network has at most { $maxNodes } and { $maxLines }. Let the query find fewer.
table-merge = Merge rows
table-merge-help = Rows of different queries with the same value in these columns become one row.
table-columns = Columns
table-column-move =
    .aria-label = Move { $column }
    .title = Drag to change the order of the columns
table-column-heading = Heading
table-column-new = New column
table-column-remove =
    .aria-label = Remove the column { $column }
    .title = Remove the column
table-add-column = Add a column
table-no-select = A table can only show a SELECT query.
table-query-unused = no column of the table is filled by this query.
table-not-combined = a query with BASE, FROM NAMED or more than one FROM can't be combined with others in a table.
