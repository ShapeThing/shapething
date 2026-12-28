## General

loading = Loading…
reading-dataset = Reading the dataset…
save = Save
cancel = Cancel
create = Create
connect = Connect
close =
    .aria-label = Close
close-button = Close
more-actions =
    .aria-label = More actions
    .title = More actions
read-more = Read more
dialog-discard-title = Discard your changes?
dialog-discard-text = What you filled in here has not been saved.
dialog-discard = Discard
dialog-keep-editing = Keep editing
help-open = Help: what is what?

## The footer

footer-license = Open source, under the GPL-3.0 licence
footer-source = Source code
footer-feedback = Questions and feedback
footer-about = About ShapeThing

## Choosing a dataset

start-help = New to linked data? Read what everything is.
start-unsupported = This browser can't open folders on your computer. For those, use a Chromium-based browser, such as Chrome or Edge. SPARQL endpoints work in any browser.
open-folder = Open a folder…
open-folder-description = Edit the Turtle files on your computer in place. They stay on your computer, unless you publish them: in a git repository you can commit and push from here.
connect-sparql = Connect a SPARQL endpoint…
connect-sparql-description = Edit the named graphs of an endpoint, in any browser.
open-example = Open the example
open-example-description = Look around in a recipe collection with its ontology and shapes. Your changes disappear when you reload.
example-hint = This is an example to try things out in. Your changes are only kept in memory: reloading the page undoes them.
recent-datasets = Recent datasets
recent-last-opened = (last opened)
recent-remove =
    .title = { $kind ->
        [sparql] Remove { $name } from the recent datasets; its graphs stay at the endpoint
       *[folder] Remove { $name } from the recent datasets; its folder is kept
    }
    .aria-label = Remove { $name } from the recent datasets

## Why linked data, on the start screen

why-title = Your data, not{"\u00A0"}your{"\u00A0"}app's
why-intro = Most software locks data inside the application. Here it is the other way around: you describe your data in open standards, and apps are built on top of it. Replace the app, this one too, and keep the data.
demo-legend = The same five events. Pick another way to see them.
demo-graph = Graph
demo-table = Table
demo-calendar = Calendar
demo-chart = Chart
demo-event-pasta = Pasta class
demo-event-truffle = Truffle days
demo-event-cheese = Cheese market
demo-event-wine = Wine tasting
demo-event-dinner = Spring dinner
demo-date = { $from }–{ $to } March
demo-guests = { $guests } guests
why-heading = What that gives you
why-outlives-title = Data outlives the app
why-outlives-text = What your data means is stored with it, in W3C standards. Other software can read it, also years from now.
why-shared-title = One source, many apps
why-shared-text = A form, a website and a report can use the same data, without an export or a copy for each.
why-links-title = Linked across datasets
why-links-text = Everything has a web address of its own. Link to a person or a place in another dataset instead of typing it over.
why-shapes-title = The editor follows your model
why-shapes-text = Forms, filters and pages are made from your shapes. Change a shape, and they change with it.
why-standards-title = Build on what exists
why-standards-text = Import a vocabulary or a standard that others use too, and add only what is your own.
why-insight-title = See what is in it
why-insight-text = Save queries, and turn them into charts, maps, timelines and tables.

## The base IRI

base-iri-change = Change the settings
metadata-edit = Edit dataset metadata
dataset-settings = Settings
storage-settings-edit = Edit storage settings
folder-set-up = Set up this folder
folder-set-up-hint = Everything you make here gets a web address of its own, starting with <code>{ $iri }</code>. That is fine to start with. Do you have an address of your own, or does the folder already have files that belong to one? Then set it under Advanced.
base-iri-hint = The Turtle files in this folder are named by appending their path to the base IRI, and relative IRIs in them, such as <code>&lt;#Shape&gt;</code>, resolve against that name. It is saved in <code>.config</code> in the folder, so it is only asked once and travels with the folder.
base-iri-files-unchanged = With another base IRI the files are not changed: their relative IRIs resolve against the new base IRI.
choose-another-folder = Choose another folder

## A SPARQL endpoint

sparql-new = Connect a SPARQL endpoint
sparql-change = Change the connection
sparql-connect-failed = Could not list the graphs at the endpoint: { $error }

## The workspace

open-failed = Could not open { $file }: { $error }
show-dataset = Show dataset
location =
    .aria-label = Location
location-dataset =
    .title = { $baseIri }, choose another graph
location-graph =
    .aria-label = Switch to another graph
    .title = Switch to another graph

## Choosing a graph

no-models = { $kind ->
    [sparql] There are no named graphs under this base IRI yet.
   *[folder] There are no Turtle (.ttl) files in this folder yet.
}
data-models = Graphs
new-model = Create graph
view-dependencies = Dependency graph
view-query = Query
download = Download
download-hint = All graphs in a zip file, each as a Turtle file
download-failed = Could not make the download: { $error }
dependencies-show =
    .aria-label = What the graph shows
dependencies-imports = Imports
dependencies-shapes = Links shapes and data
dependencies-uses = Refers to it, but does not import it
dependencies-uses-imported = Refers to it, imported through another graph
dependencies-elsewhere = Graphs from outside the dataset
new-model-hint = { $kind ->
    [sparql] With a type it is created at the endpoint right away, empty only when you first save it. Its IRI is the base IRI followed by its path: <code>model</code> is <code>&lt;{ $iri }&gt;</code>.
    [example] It is kept in memory, until the page is reloaded. Its IRI is the base IRI followed by its path: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
   *[folder] With a type it is created in this folder right away, empty only when you first save it. Its IRI is the base IRI followed by its path: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
}
file-browser =
    .aria-label = Graphs in { $dataset }
tree-expand-below = <kbd>{ $key }</kbd> + click to expand all
file-browser-search =
    .placeholder = Search graphs, or pick a type…
    .aria-label = Search graphs, or pick a type
file-browser-types =
    .aria-label = Types of graphs
file-browser-type-remove =
    .title = Stop showing only { $type }
    .aria-label = Stop showing only { $type }
file-browser-no-match = No graphs match.
named-graph = Named graph
graph-kind-knowledge = Knowledge
graph-kind-shapes = Shapes
graph-kind-data = Data
graph-kind-metadata = Metadata
graph-kind-visualisations = Visualisations
file-browser-help = What do these types mean?
graph-kind-knowledge-about = Which kinds of things there are and what the words mean, such as “a recipe has ingredients”.
graph-kind-shapes-about = What the data has to look like, and with that the forms to fill it in.
graph-kind-data-about = The things themselves, such as each recipe.
graph-kind-metadata-about = What this dataset is about and who made it. It is at the top of this page.
graph-kind-visualisations-about = Saved queries, with the charts, maps and tables made of them.
graph-rename = Rename
graph-rename-title = Rename { $name }
graph-path = { $kind ->
    [sparql] Path
   *[folder] File, with its folders
}
graph-rename-hint = { $count ->
    [0] What is in the graph keeps its own IRI. The title is changed on the graph's own page.
    [one] The graph that refers to it is updated too. What is in the graph keeps its own IRI. The title is changed on the graph's own page.
   *[other] The { $count } graphs that refer to it are updated too, where they name the graph itself. What is in the graph keeps its own IRI. The title is changed on the graph's own page.
}
graph-exists = There is already a graph by that name.
graph-delete = Delete
graph-delete-title = Delete { $name }?
graph-delete-text = { $kind ->
    [sparql] The graph { $path } and everything in it are deleted at the endpoint. This cannot be undone.
    [example] The graph { $path } and everything in it are gone until you reload the page.
   *[folder] The file { $path } and everything in it are removed from the folder. This cannot be undone here.
}
graph-delete-references = { $count ->
    [one] Another graph refers to what is in it, and is not changed.
   *[other] { $count } other graphs refer to what is in it, and are not changed.
}
graph-delete-failed = Not deleted: { $error }
file-browser-favorite =
    .title = Add { $name } to the favorites
    .aria-label = Add { $name } to the favorites
file-browser-unfavorite =
    .title = Remove { $name } from the favorites
    .aria-label = Remove { $name } from the favorites
file-browser-things = { $count ->
    [one] 1 thing
   *[other] { $count } things
}
file-browser-count = { $kind ->
    [sparql] { $count ->
        [one] 1 graph
       *[other] { $count } graphs
    }
   *[folder] { $count ->
        [one] 1 file
       *[other] { $count } files
    }
}

## Saving

save-conflict = { $kind ->
    [sparql] Not saved: the graph was changed at the endpoint since it was opened, and saving would undo that. Your changes are kept here; open the graph again to see the other changes.
   *[folder] Not saved: the file was changed since it was opened.
}
leave-title = Leave without saving?
leave-confirm = { $count ->
    [one] 1 item in this graph has changes that are not saved yet. They are lost when you leave.
   *[other] { $count } items in this graph have changes that are not saved yet. They are lost when you leave.
}
leave = Leave
leave-stay = Stay here
save-failed = Not saved: { $error }
save-error-dismiss =
    .title = Dismiss
    .aria-label = Dismiss

## Publishing

git-unavailable = Publishing is not available: { $error }
git-everything-published =
    .title = Everything is published
git-publish = Publish
git-save-version = Save version
git-publish-files = { $count ->
    [one] Publish 1 changed file
   *[other] Publish { $count } changed files
}
git-save-version-files = { $count ->
    [one] Save version of 1 changed file
   *[other] Save version of { $count } changed files
}
git-publishing = Publishing…
git-change-added = new
git-change-modified = changed
git-change-deleted = removed
git-description = What did you change?
git-default-description = { $more ->
    [0] Update { $files }
   *[other] Update { $files } and { $more } more
}
git-by = By
git-name = Your name
git-email = Your email
git-waiting = { $count ->
    [one] 1 earlier change is waiting to be published.
   *[other] { $count } earlier changes are waiting to be published.
}
git-to = To
git-token-hint = Publishing needs an access token that may change { $online }, such as a GitHub fine-grained token with the Contents permission. It is forgotten when you close this tab. A browser can't reach a git host directly, so your changes and the token go there through our server, <code>{ $proxy }</code>.
git-token = Access token
git-username = Username <hint>(only when your host asks for one)</hint>
git-kept-unpublished = Your changes are kept, but could not be published yet: { $error }

## App settings

app-settings = App settings
app-settings-open =
    .title = App settings
    .aria-label = App settings
app-settings-language = Language
app-settings-language-hint = The language of the app's own text, such as its buttons and headings. Content labels follow the language of the data, chosen separately in the toolbar.

# A saved query over an endpoint
query-label-at-endpoint = A SPARQL endpoint does not know st:label. Ask for the label itself, such as with rdfs:label.
