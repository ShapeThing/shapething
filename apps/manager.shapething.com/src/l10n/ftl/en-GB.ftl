## General

loading = Loading…
reading-project = Reading the project…
save = Save
cancel = Cancel
create = Create

## Choosing a project

start-intro = Edit SHACL shapes and OWL ontologies in a folder on your computer or in the named graphs of a SPARQL endpoint. A folder never leaves your machine, its Turtle files are read and written in place, and when it is a git repository the changes can be committed and pushed from here.
start-unsupported = This browser can't open folders on your computer, for those use a Chromium based browser, such as Chrome or Edge. SPARQL endpoints work in any browser.
open-folder = Open a folder…
connect-sparql = Connect a SPARQL endpoint…
recent-projects = Recent projects
recent-last-opened = (last opened)
recent-remove =
    .title = { $kind ->
        [sparql] Remove { $name } from the recent projects, its graphs stay at the endpoint
       *[folder] Remove { $name } from the recent projects, its folder is kept
    }
    .aria-label = Remove { $name } from the recent projects

## The base IRI

base-iri-change = Change the base IRI
project-settings = Settings
project-settings-edit = Edit
base-iri-set = Set the base IRI of this folder
base-iri-hint = The Turtle files in this folder are named by appending their path to the base IRI, and relative IRIs in them, such as <code>&lt;#Shape&gt;</code>, resolve against that name. It is saved in <code>.config</code> in the folder, so it is only asked once and travels with the folder.
base-iri-files-unchanged = The files are not changed, their relative IRIs resolve against the new base IRI.
choose-another-folder = Choose another folder

## A SPARQL endpoint

sparql-new = Connect a SPARQL endpoint
sparql-change = Change the connection
sparql-connect-failed = Could not list the graphs at the endpoint: { $error }

## The workspace

open-failed = Could not open { $file }: { $error }
choose-another-model = Choose another data model
location =
    .aria-label = Location
location-project =
    .title = { $project }, choose another data model

## Choosing a graph

no-models = { $kind ->
    [sparql] There are no named graphs under this base IRI yet.
   *[folder] There are no Turtle (.ttl) files in this folder yet.
}
data-models = Graphs
new-model = Create graph
new-model-hint = { $kind ->
    [sparql] With a type, created at the endpoint right away; empty, created there on the first save. Its IRI is the base IRI followed by its path: <code>model</code> is <code>&lt;{ $iri }&gt;</code>.
   *[folder] With a type, created in this folder right away; empty, created there on the first save. Its IRI is the base IRI followed by its path: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
}
new-model-file = { $kind ->
    [sparql] Path
   *[folder] File
}
new-model-kind = Type
new-model-data = Data
new-model-data-model = Data model (knowledge + shapes)
new-model-knowledge = Knowledge
new-model-shapes = Shapes
new-model-empty = Empty
file-browser =
    .aria-label = Graphs in { $project }
file-browser-name = Name
file-browser-contents = Contents
file-browser-data-model = Data model
file-browser-data = Data
file-browser-data-graph = Data graph
file-browser-linked = linked to { $graphs }
graph-contents-concepts = { $concepts ->
    [one] 1 concept
   *[other] { $concepts } concepts
}{ $schemes ->
    [0] {""}
    [one] {" "}in 1 concept scheme
   *[other] {" "}in { $schemes } concept schemes
}
graph-contents-triples = { $triples ->
    [one] 1 triple
   *[other] { $triples } triples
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
