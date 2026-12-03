## General

loading = Loading…
reading-folder = Reading the folder…
save = Save
cancel = Cancel
create = Create

## Choosing a folder

start-intro = Edit the SHACL shapes and OWL ontologies in a folder on your computer. Nothing leaves your machine, the Turtle files are read and written in place. When the folder is a git repository, the changes can be committed and pushed from here.
start-unsupported = This browser can't open folders on your computer. Use a Chromium based browser, such as Chrome or Edge.
open-folder = Open a folder…
recent-folders = Recent folders
recent-last-opened = (last opened)
recent-remove = Remove
    .title = Remove { $name } from the recent folders, the folder itself is kept
    .aria-label = Remove { $name } from the recent folders

## The base IRI

base-iri-change = Change the base IRI
base-iri-set = Set the base IRI of this folder
base-iri-hint = The Turtle files in this folder are named by appending their path to the base IRI, and relative IRIs in them, such as <code>&lt;#Shape&gt;</code>, resolve against that name. It is saved in <code>.config</code> in the folder, so it is only asked once and travels with the folder.
base-iri = Base IRI
base-iri-input =
    .title = An IRI that ends on a / or a #
base-iri-example = <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>
base-iri-invalid = The base IRI ends on a / or a #.
base-iri-files-unchanged = The files are not changed, their relative IRIs resolve against the new base IRI.
choose-another-folder = Choose another folder

## The workspace

close-folder = Close folder
open-failed = Could not open { $file }: { $error }
choose-another-model = Choose another data model
location =
    .aria-label = Location
location-folder =
    .title = { $folder }, choose another data model
folder-settings =
    .title = Change the base IRI
    .aria-label = Folder settings

## Choosing a data model

choose-model = Choose the data model to edit
no-ttl-files = There are no Turtle (.ttl) files in this folder yet.
new-model = New data model…
new-model-hint = Starts empty. The file is created in this folder when you first save. Its IRI is the base IRI followed by its path: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
new-model-file = File
file-browser =
    .aria-label = Data models in { $folder }
file-browser-name = Name
file-browser-model = Data model
file-browser-count = { $count ->
    [one] 1 file
   *[other] { $count } files
}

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
