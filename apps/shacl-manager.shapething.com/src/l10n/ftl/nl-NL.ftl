## General

loading = Laden…
reading-folder = De map lezen…
save = Opslaan
cancel = Annuleren
create = Aanmaken

## Choosing a folder

start-intro = Bewerk de SHACL-shapes en OWL-ontologieën in een map op je computer. Niets verlaat je computer: de Turtle-bestanden worden ter plekke gelezen en geschreven. Is de map een git-repository, dan kunnen de wijzigingen van hieruit worden gecommit en gepusht.
start-unsupported = Deze browser kan geen mappen op je computer openen. Gebruik een browser op basis van Chromium, zoals Chrome of Edge.
open-folder = Een map openen…
recent-folders = Recente mappen
recent-last-opened = (laatst geopend)
recent-remove = Verwijderen
    .title = { $name } uit de recente mappen verwijderen, de map zelf blijft bestaan
    .aria-label = { $name } uit de recente mappen verwijderen

## The base IRI

base-iri-change = De basis-IRI wijzigen
base-iri-set = De basis-IRI van deze map instellen
base-iri-hint = De Turtle-bestanden in deze map krijgen hun naam door hun pad achter de basis-IRI te zetten, en relatieve IRI's erin, zoals <code>&lt;#Shape&gt;</code>, worden ten opzichte van die naam opgelost. Hij wordt opgeslagen in <code>.config</code> in de map, zodat hij maar één keer gevraagd wordt en met de map meegaat.
base-iri = Basis-IRI
base-iri-input =
    .title = Een IRI die eindigt op een / of een #
base-iri-example = <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>
base-iri-invalid = De basis-IRI eindigt op een / of een #.
base-iri-files-unchanged = De bestanden worden niet gewijzigd, hun relatieve IRI's worden ten opzichte van de nieuwe basis-IRI opgelost.
choose-another-folder = Een andere map kiezen

## The workspace

close-folder = Map sluiten
open-failed = Kon { $file } niet openen: { $error }
choose-another-model = Een ander datamodel kiezen
location =
    .aria-label = Locatie
location-folder =
    .title = { $folder }, een ander datamodel kiezen
folder-settings =
    .title = De basis-IRI wijzigen
    .aria-label = Instellingen van de map

## Choosing a data model

choose-model = Kies het datamodel om te bewerken
no-ttl-files = Er staan nog geen Turtle-bestanden (.ttl) in deze map.
new-model = Nieuw datamodel…
new-model-hint = Begint leeg. Het bestand wordt in deze map aangemaakt wanneer je voor het eerst opslaat. Zijn IRI is de basis-IRI gevolgd door zijn pad: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
new-model-file = Bestand
file-browser =
    .aria-label = Datamodellen in { $folder }
file-browser-name = Naam
file-browser-model = Datamodel
file-browser-count = { $count ->
    [one] 1 bestand
   *[other] { $count } bestanden
}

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
