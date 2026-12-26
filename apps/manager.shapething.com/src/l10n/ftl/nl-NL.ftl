## General

loading = Laden…
reading-dataset = De dataset lezen…
save = Opslaan
cancel = Annuleren
create = Aanmaken

## Choosing a dataset

start-intro = Beheer Linked data, makkelijk en snel. Data, modellen, ontologieën, thesauri, alles...
start-unsupported = Deze browser kan geen mappen op je computer openen, gebruik daarvoor een browser op basis van Chromium, zoals Chrome of Edge. SPARQL-endpoints werken in elke browser.
open-folder = Een map openen…
open-folder-description = Bewerk de Turtle-bestanden op je computer ter plekke. Ze verlaten je computer nooit, en in een git-repository kun je van hieruit committen en pushen.
connect-sparql = Een SPARQL-endpoint koppelen…
connect-sparql-description = Bewerk de named graphs van een endpoint, in elke browser.
open-example = Het voorbeeld openen
open-example-description = Kijk rond in een receptenverzameling met haar ontologie en shapes. Je wijzigingen verdwijnen als je herlaadt.
example-hint = Dit is een voorbeeld om dingen in uit te proberen. Je wijzigingen blijven alleen in het geheugen: de pagina herladen maakt ze ongedaan.
recent-datasets = Recente datasets
recent-last-opened = (laatst geopend)
recent-remove =
    .title = { $kind ->
        [sparql] { $name } uit de recente datasets verwijderen, de graphs blijven op het endpoint
       *[folder] { $name } uit de recente datasets verwijderen, de map blijft bestaan
    }
    .aria-label = { $name } uit de recente datasets verwijderen

## The base IRI

base-iri-change = De instellingen wijzigen
metadata-edit = De metadata bewerken
dataset-settings = Instellingen
dataset-settings-edit = Wijzigen
base-iri-set = De basis-IRI van deze map instellen
base-iri-hint = De Turtle-bestanden in deze map krijgen hun naam door hun pad achter de basis-IRI te zetten, en relatieve IRI's erin, zoals <code>&lt;#Shape&gt;</code>, worden ten opzichte van die naam opgelost. Hij wordt opgeslagen in <code>.config</code> in de map, zodat hij maar één keer gevraagd wordt en met de map meegaat.
base-iri-files-unchanged = Met een andere basis-IRI worden de bestanden niet gewijzigd, hun relatieve IRI's worden ten opzichte van de nieuwe basis-IRI opgelost.
choose-another-folder = Een andere map kiezen

## A SPARQL endpoint

sparql-new = Een SPARQL-endpoint koppelen
sparql-change = De koppeling wijzigen
sparql-connect-failed = Kon de graphs op het endpoint niet opvragen: { $error }

## The workspace

open-failed = Kon { $file } niet openen: { $error }
show-dataset = Dataset tonen
location =
    .aria-label = Locatie
location-dataset =
    .title = { $baseIri }, een andere graph kiezen
location-graph =
    .aria-label = Naar een andere graph
    .title = Naar een andere graph

## Choosing a graph

no-models = { $kind ->
    [sparql] Er zijn nog geen named graphs onder deze basis-IRI.
   *[folder] Er staan nog geen Turtle-bestanden (.ttl) in deze map.
}
data-models = Graphs
new-model = Graph aanmaken
view-dependencies = Dependency graph
view-query = Query
dependencies-show =
    .aria-label = Wat de graph toont
dependencies-imports = Importeert
dependencies-shapes = Verbindt shapes en data
dependencies-uses = Verwijst ernaar, maar importeert het niet
dependencies-uses-imported = Verwijst ernaar, geïmporteerd via een andere graph
dependencies-elsewhere = Graphs van buiten de dataset
new-model-hint = { $kind ->
    [sparql] Met een type direct op het endpoint aangemaakt; leeg aangemaakt bij de eerste keer opslaan. Zijn IRI is de basis-IRI gevolgd door zijn pad: <code>model</code> is <code>&lt;{ $iri }&gt;</code>.
    [example] Hij blijft in het geheugen, tot de pagina herladen wordt. Zijn IRI is de basis-IRI gevolgd door zijn pad: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
   *[folder] Met een type direct in deze map aangemaakt; leeg aangemaakt bij de eerste keer opslaan. Zijn IRI is de basis-IRI gevolgd door zijn pad: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
}
file-browser =
    .aria-label = Graphs in { $dataset }
tree-expand-below = <kbd>{ $key }</kbd> + klik om alles uit te klappen
file-browser-search =
    .placeholder = Graphs zoeken…
    .aria-label = Graphs zoeken
file-browser-types =
    .aria-label = Alleen deze typen tonen
file-browser-no-match = Geen graphs gevonden.
named-graph = Named graph
graph-kind-knowledge = Kennis
graph-kind-shapes = Shapes
graph-kind-data = Data
graph-kind-metadata = Metadata
graph-kind-visualisations = Visualisaties
file-browser-favorite =
    .title = { $name } aan de favorieten toevoegen
    .aria-label = { $name } aan de favorieten toevoegen
file-browser-unfavorite =
    .title = { $name } uit de favorieten verwijderen
    .aria-label = { $name } uit de favorieten verwijderen
file-browser-things = { $count ->
    [one] 1 ding
   *[other] { $count } dingen
}
file-browser-count = { $kind ->
    [sparql] { $count ->
        [one] 1 graph
       *[other] { $count } graphs
    }
   *[folder] { $count ->
        [one] 1 bestand
       *[other] { $count } bestanden
    }
}

## Saving

save-conflict = { $kind ->
    [sparql] Niet opgeslagen: de graph is op het endpoint gewijzigd sinds hij geopend werd, en opslaan zou dat ongedaan maken. Je wijzigingen blijven hier bewaard; open het datamodel opnieuw om de andere wijzigingen te zien.
   *[folder] Niet opgeslagen: het bestand is gewijzigd sinds het geopend werd.
}
leave-confirm = { $count ->
    [one] Deze graph heeft 1 niet-opgeslagen wijziging, die verloren gaat als je hem verlaat. Toch verlaten?
   *[other] Deze graph heeft { $count } niet-opgeslagen wijzigingen, die verloren gaan als je hem verlaat. Toch verlaten?
}
save-failed = Niet opgeslagen: { $error }
save-error-dismiss =
    .title = Sluiten
    .aria-label = Sluiten

## Publishing

git-unavailable = Publiceren is niet beschikbaar: { $error }
git-everything-published =
    .title = Alles is gepubliceerd
git-publish = Publiceren
git-save-version = Versie opslaan
git-publish-files = { $count ->
    [one] 1 gewijzigd bestand publiceren
   *[other] { $count } gewijzigde bestanden publiceren
}
git-save-version-files = { $count ->
    [one] Versie van 1 gewijzigd bestand opslaan
   *[other] Versie van { $count } gewijzigde bestanden opslaan
}
git-publishing = Publiceren…
git-change-added = nieuw
git-change-modified = gewijzigd
git-change-deleted = verwijderd
git-description = Wat heb je gewijzigd?
git-default-description = { $more ->
    [0] { $files } bijgewerkt
   *[other] { $files } en { $more } meer bijgewerkt
}
git-by = Door
git-name = Je naam
git-email = Je e-mailadres
git-waiting = { $count ->
    [one] 1 eerdere wijziging wacht om gepubliceerd te worden.
   *[other] { $count } eerdere wijzigingen wachten om gepubliceerd te worden.
}
git-to = Naar
git-token-hint = Publiceren vraagt om een toegangstoken dat { $online } mag wijzigen, zoals een fine-grained token van GitHub met de Contents-permissie. Het wordt vergeten wanneer je dit tabblad sluit.
git-token = Toegangstoken
git-username = Gebruikersnaam <hint>(alleen als je host erom vraagt)</hint>
git-kept-unpublished = Je wijzigingen zijn bewaard, maar konden nog niet gepubliceerd worden: { $error }

## App settings

app-settings = App-instellingen
app-settings-open =
    .title = App-instellingen
    .aria-label = App-instellingen
app-settings-language = Taal
app-settings-language-hint = De taal van de eigen tekst van de app, zoals de knoppen en koppen. Inhoudslabels volgen de taal van de data, die apart in de werkbalk gekozen wordt.
app-settings-close = Klaar

# A saved query over an endpoint
query-label-at-endpoint = Een SPARQL-endpoint kent st:label niet. Vraag het label zelf op, bijvoorbeeld met rdfs:label.
