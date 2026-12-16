## General

loading = Loading…
close =
    .aria-label = Close
cancel = Cancel
edit = Edit
delete = Delete
more-actions =
    .aria-label = More actions
    .title = More actions
blank-node = (blank node)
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
data-model-settings =
    .aria-label = Data model settings
    .title = Data model settings
data-model-loading = Loading the data model…

## Perspectives and origins

perspective =
    .aria-label = Perspective
perspective-shapes = Shapes
perspective-knowledge = Knowledge
origin-managed = Managed
origin-imported = Imported

## Kinds of node

kind-class = Class
kind-shape = Shape
kind-group = Property group
kind-class-and-shape = Class and shape
kind-property = Property
kind-query = Query
kind-rule = Rule
kind-individual = Individual

## Search

search-open =
    .aria-label = Search the data model (Ctrl+K)
    .title = Search the data model (Ctrl+K)
search-input =
    .placeholder = Search classes, shapes, properties, queries and rules
    .aria-label = Search the data model
search-in = in { $shape }
search-hint-move = to move
search-hint-open = to open
search-hint-close = to close
search-no-match = Nothing matches “{ $query }”.

## Create buttons

new-class = New class
new-shape = New shape
new-group = New group
property-tree-move =
    .aria-label = Move { $label }
    .title = Drag to move: up or down to reorder, sideways in or out of a group
property-tree-unused-groups = Groups this shape doesn’t use yet: drop a property on one to put it there.
new-property = New property
new-individual = New individual
new-query = New query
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
content-language = Language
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
sidebar-view-graph = Graph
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
filter-setting-search = Search field
    .title = Filter by label or IRI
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
filter-setting-graph = Graph tab
    .title = The data model as a graph, next to the hierarchy
graph-expand =
    .title = Show the graph over the page
    .aria-label = Show the graph over the page
graph-collapse =
    .title = Show the page again
    .aria-label = Show the page again
graph-zoom-in =
    .title = Zoom in
    .aria-label = Zoom in
graph-zoom-out =
    .title = Zoom out
    .aria-label = Zoom out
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
tree-expand-all =
    .aria-label = Expand all
    .title = Expand all
tree-collapse-all =
    .aria-label = Collapse all
    .title = Collapse all

## Resizers

-resize-hint = Drag to resize, double click to reset
resize-sidebar =
    .aria-label = Resize the sidebar
    .title = { -resize-hint }
resize-list =
    .aria-label = Resize the list
    .title = { -resize-hint }
resize-aside =
    .aria-label = Resize the side panel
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
class-individuals-loading = Loading individuals…
class-individuals-empty = No individuals of this class.

## Saving

updating = Updating…
saving = Saving…
save-changes = Save changes
discard-confirm = { $count ->
    [one] Discard 1 change? This cannot be undone.
   *[other] Discard { $count } changes? This cannot be undone.
}

## Editing

edit-title = Edit { $label }
delete-title = Delete { $label }?
delete-description = This removes it from the data model, together with the references to it.
-blank-node-unreferable = A blank node from an import can't be referred to from the data model.
enable = Enable
    .title = { -blank-node-unreferable }
disable = Disable
    .title = { -blank-node-unreferable }

## Related nodes

related-shapes = Related shapes
related-shapes-loading = Loading related shapes…
related-properties = Related properties
used-in = Used in
also-used-in = Also used in
targeted-class = Targeted class
targeted-class-named = Targeted class: { $label }

## Preview

preview-all = Preview with all matching Shapes
preview-shape-only = Preview this Shape only
preview-title = Preview of { $label }
preview-view = View
preview-edit = Edit
preview-generating = Generating an example…
preview-error = Could not generate an example: { $error }

## The page an origin opens on

intro-shapes-heading = SHACL shapes
intro-shapes = A SHACL shape describes what data should look like: which properties a resource of a class has, how many values each may have, and of which type. Shapes are used to validate data and to build the forms and views of the SHACL renderer.
intro-knowledge-heading = OWL and RDFS knowledge
intro-knowledge = An ontology, written in OWL and RDFS, describes what things mean: the classes there are, the properties between them, and how they relate through subclasses, domains and ranges. Where a shape says what data must look like, the ontology says what it means.
intro-data-model-heading = What a data model is
intro-data-model = A data model is one Turtle file: an ontology (OWL) that says what things mean, SHACL shapes that say how data should look, or both. It can import other data models; what they declare is shown alongside, but only what this data model declares itself is edited here.
data-model-details = Name, prefix and imports of the data model
intro-data-model-untyped = This data model is neither an ontology nor a shapes graph yet. <link>Describe the data model</link> and choose what it is.
overview-node-shapes = Node shapes
overview-property-shapes = Property shapes
overview-property-groups = Property groups
overview-classes = Classes
overview-properties = Properties
intro-sidebar-heading = In the sidebar
intro-sidebar-shapes-hierarchy = <strong>Hierarchy</strong>: shapes with an <code>sh:targetClass</code>, nested by the subclass hierarchy of the classes they target.
intro-sidebar-shapes-other = <strong>Other shapes</strong>: shapes without a target class, often reused by other shapes through <code>sh:node</code>.
intro-sidebar-knowledge-hierarchy = <strong>Hierarchy</strong>: named classes, nested by <code>rdfs:subClassOf</code>.
intro-sidebar-knowledge-anonymous = <strong>Anonymous classes</strong>: class expressions without an IRI, such as restrictions and <code>owl:unionOf</code> lists.
intro-sidebar-pick = Pick an item in the sidebar to see everything that is said about it.
intro-empty-heading = An empty data model
intro-empty = Nothing is declared here yet. Start by <link>describing the data model</link> and choosing the ontologies and shapes it imports, or create a shape or class with the buttons in the sidebar.
intro-managed-heading = What managed means
intro-managed = Managed is what this data model declares itself, in its own graph <code>{ $graph }</code>. This is the part you work on: it can be edited and added to here, and every change is handed to the application to save.
intro-imported-heading = What imported means
intro-imported = Imported is what the data model takes from other sources through <code>owl:imports</code>, such as published standards and application profiles. It is shown read-only: it changes only where it is published. Imports are kept in the browser, so they load fast next time.
intro-imported-cached = (from the browser cache)
intro-imports-none = This data model imports nothing.
intro-imports-failed = These imports could not be loaded:

## Turtle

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
    .title = Make a shape in the data model that targets this class
profile-constrained = In the profile: { $shapes }
profile-add = Add to { $shape }, constrained as the ontology says
profile-add-new = Add to a new shape for { $class }, constrained as the ontology says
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
