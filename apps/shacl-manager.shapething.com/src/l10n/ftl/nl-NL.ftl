## General

loading = Laden…
reading-project = Het project lezen…
save = Opslaan
cancel = Annuleren
create = Aanmaken

## Choosing a project

start-intro = Bewerk SHACL-shapes en OWL-ontologieën in een map op je computer of in de named graphs van een SPARQL-endpoint. Een map verlaat je computer nooit: de Turtle-bestanden worden ter plekke gelezen en geschreven, en is de map een git-repository, dan kunnen de wijzigingen van hieruit worden gecommit en gepusht.
start-unsupported = Deze browser kan geen mappen op je computer openen, gebruik daarvoor een browser op basis van Chromium, zoals Chrome of Edge. SPARQL-endpoints werken in elke browser.
open-folder = Een map openen…
connect-sparql = Een SPARQL-endpoint koppelen…
recent-projects = Recente projecten
recent-last-opened = (laatst geopend)
recent-remove =
    .title = { $kind ->
        [sparql] { $name } uit de recente projecten verwijderen, de graphs blijven op het endpoint
       *[folder] { $name } uit de recente projecten verwijderen, de map blijft bestaan
    }
    .aria-label = { $name } uit de recente projecten verwijderen

## The base IRI

base-iri-change = De basis-IRI wijzigen
project-settings = Instellingen
project-settings-edit = Wijzigen
base-iri-set = De basis-IRI van deze map instellen
base-iri-hint = De Turtle-bestanden in deze map krijgen hun naam door hun pad achter de basis-IRI te zetten, en relatieve IRI's erin, zoals <code>&lt;#Shape&gt;</code>, worden ten opzichte van die naam opgelost. Hij wordt opgeslagen in <code>.config</code> in de map, zodat hij maar één keer gevraagd wordt en met de map meegaat.
base-iri-files-unchanged = De bestanden worden niet gewijzigd, hun relatieve IRI's worden ten opzichte van de nieuwe basis-IRI opgelost.
choose-another-folder = Een andere map kiezen

## A SPARQL endpoint

sparql-new = Een SPARQL-endpoint koppelen
sparql-change = De koppeling wijzigen
sparql-connect-failed = Kon de graphs op het endpoint niet opvragen: { $error }

## The workspace

open-failed = Kon { $file } niet openen: { $error }
choose-another-model = Een ander datamodel kiezen
location =
    .aria-label = Locatie
location-project =
    .title = { $project }, een ander datamodel kiezen

## Choosing a graph

no-models = { $kind ->
    [sparql] Er zijn nog geen named graphs onder deze basis-IRI.
   *[folder] Er staan nog geen Turtle-bestanden (.ttl) in deze map.
}
data-models = Graphs
new-model = Graph aanmaken
new-model-hint = { $kind ->
    [sparql] Met een type direct op het endpoint aangemaakt; leeg aangemaakt bij de eerste keer opslaan. Zijn IRI is de basis-IRI gevolgd door zijn pad: <code>model</code> is <code>&lt;{ $iri }&gt;</code>.
   *[folder] Met een type direct in deze map aangemaakt; leeg aangemaakt bij de eerste keer opslaan. Zijn IRI is de basis-IRI gevolgd door zijn pad: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
}
new-model-file = { $kind ->
    [sparql] Pad
   *[folder] Bestand
}
new-model-kind = Type
new-model-data = Data
new-model-data-model = Datamodel (kennis + shapes)
new-model-knowledge = Kennis
new-model-shapes = Shapes
new-model-empty = Leeg
file-browser =
    .aria-label = Graphs in { $project }
file-browser-name = Naam
file-browser-contents = Inhoud
file-browser-data-model = Datamodel
file-browser-data = Data
file-browser-data-graph = Datagraph
file-browser-linked = gekoppeld aan { $graphs }
graph-contents-concepts = { $concepts ->
    [one] 1 begrip
   *[other] { $concepts } begrippen
}{ $schemes ->
    [0] {""}
    [one] {" "}in 1 begrippenkader
   *[other] {" "}in { $schemes } begrippenkaders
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
        [one] 1 bestand
       *[other] { $count } bestanden
    }
}

## Saving

save-conflict = { $kind ->
    [sparql] Niet opgeslagen: de graph is op het endpoint gewijzigd sinds hij geopend werd, en opslaan zou dat ongedaan maken. Je wijzigingen blijven hier bewaard; open het datamodel opnieuw om de andere wijzigingen te zien.
   *[folder] Niet opgeslagen: het bestand is gewijzigd sinds het geopend werd.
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
