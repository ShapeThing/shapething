## General

loading = Loading…
reading-dataset = Reading the dataset…
save = Save
cancel = Cancel
create = Create

## Choosing a dataset

start-intro = Manage Linked data, easy and quick. Data, models, ontologies, thesauri, anything...
start-unsupported = This browser can't open folders on your computer, for those use a Chromium based browser, such as Chrome or Edge. SPARQL endpoints work in any browser.
open-folder = Open a folder…
open-folder-description = Edit the Turtle files on your computer in place. They never leave your machine, and in a git repository you can commit and push from here.
connect-sparql = Connect a SPARQL endpoint…
connect-sparql-description = Edit the named graphs of an endpoint, in any browser.
open-example = Open the example
open-example-description = Look around in a recipe collection with its ontology and shapes. Your changes disappear when you reload.
example-hint = This is an example to try things out in. Your changes are only kept in memory: reloading the page undoes them.
recent-datasets = Recent datasets
recent-last-opened = (last opened)
recent-remove =
    .title = { $kind ->
        [sparql] Remove { $name } from the recent datasets, its graphs stay at the endpoint
       *[folder] Remove { $name } from the recent datasets, its folder is kept
    }
    .aria-label = Remove { $name } from the recent datasets

## The base IRI

base-iri-change = Change the settings
metadata-edit = Edit the metadata
dataset-settings = Settings
dataset-settings-edit = Edit
base-iri-set = Set the base IRI of this folder
base-iri-hint = The Turtle files in this folder are named by appending their path to the base IRI, and relative IRIs in them, such as <code>&lt;#Shape&gt;</code>, resolve against that name. It is saved in <code>.config</code> in the folder, so it is only asked once and travels with the folder.
base-iri-files-unchanged = With another base IRI the files are not changed, their relative IRIs resolve against the new base IRI.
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
dependencies-show =
    .aria-label = What the graph shows
dependencies-imports = Imports
dependencies-shapes = Links shapes and data
dependencies-uses = Refers to it, but does not import it
dependencies-uses-imported = Refers to it, imported through another graph
dependencies-elsewhere = Graphs from outside the dataset
new-model-hint = { $kind ->
    [sparql] With a type, created at the endpoint right away; empty, created there on the first save. Its IRI is the base IRI followed by its path: <code>model</code> is <code>&lt;{ $iri }&gt;</code>.
    [example] It is kept in memory, until the page is reloaded. Its IRI is the base IRI followed by its path: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
   *[folder] With a type, created in this folder right away; empty, created there on the first save. Its IRI is the base IRI followed by its path: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
}
file-browser =
    .aria-label = Graphs in { $dataset }
tree-expand-below = <kbd>{ $key }</kbd> + click to expand all
file-browser-search =
    .placeholder = Search graphs…
    .aria-label = Search graphs
file-browser-types =
    .aria-label = Show only these types
file-browser-no-match = No graphs match.
named-graph = Named graph
graph-kind-knowledge = Knowledge
graph-kind-shapes = Shapes
graph-kind-data = Data
graph-kind-metadata = Metadata
graph-kind-visualisations = Visualisations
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
    [sparql] Not saved: the graph was changed at the endpoint since it was opened, and saving would undo that. Your changes are kept here; open the data model again to see the other changes.
   *[folder] Not saved: the file was changed since it was opened.
}
leave-confirm = { $count ->
    [one] This graph has 1 unsaved change, which is lost when you leave it. Leave anyway?
   *[other] This graph has { $count } unsaved changes, which are lost when you leave it. Leave anyway?
}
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
git-token-hint = Publishing needs an access token that may change { $online }, such as a GitHub fine-grained token with the Contents permission. It is forgotten when you close this tab.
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
app-settings-close = Done

# A saved query over an endpoint
query-label-at-endpoint = A SPARQL endpoint does not know st:label. Ask for the label itself, such as with rdfs:label.
