## General

loading = Laden…
reading-dataset = De dataset lezen…
save = Opslaan
cancel = Annuleren
create = Aanmaken
connect = Verbinden
close =
    .aria-label = Sluiten
close-button = Sluiten
more-actions =
    .aria-label = Meer acties
    .title = Meer acties
read-more = Lees meer
dialog-discard-title = Je wijzigingen weggooien?
dialog-discard-text = Wat je hier hebt ingevuld, is niet opgeslagen.
dialog-discard = Weggooien
dialog-keep-editing = Verder bewerken
help-open = Hulp: wat is wat?

## The footer

footer-license = Open source, onder de GPL-3.0-licentie
footer-source = Broncode
footer-feedback = Vragen en feedback
footer-about = Over ShapeThing

## Choosing a dataset

start-help = Nog niet bekend met linked data? Lees wat alles is.
start-unsupported = Deze browser kan geen mappen op je computer openen. Gebruik daarvoor een browser op basis van Chromium, zoals Chrome of Edge. SPARQL-endpoints werken in elke browser.
open-folder = Een map openen…
open-folder-description = Bewerk de Turtle-bestanden op je computer ter plekke. Ze blijven op je computer, tenzij je ze publiceert: in een git-repository kun je van hieruit committen en pushen.
connect-sparql = Een SPARQL-endpoint koppelen…
connect-sparql-description = Bewerk de benoemde grafen van een endpoint, in elke browser.
open-example = Het voorbeeld openen
open-example-description = Kijk rond in een receptenverzameling met haar ontologie en shapes. Je wijzigingen verdwijnen als je herlaadt.
example-hint = Dit is een voorbeeld om dingen in uit te proberen. Je wijzigingen worden alleen in het geheugen bewaard: als je de pagina herlaadt, zijn ze weg.
recent-datasets = Recente datasets
recent-last-opened = (laatst geopend)
recent-remove =
    .title = { $kind ->
        [sparql] { $name } uit de recente datasets verwijderen; de grafen blijven op het endpoint
       *[folder] { $name } uit de recente datasets verwijderen; de map blijft bestaan
    }
    .aria-label = { $name } uit de recente datasets verwijderen

## Why linked data, on the start screen

why-title = Jouw data, niet{"\u00A0"}die van je app
why-intro = De meeste software sluit data op in de applicatie. Hier is het andersom: je beschrijft je data in open standaarden, en apps worden daarop gebouwd. Vervang de app, ook deze, en houd de data.
demo-legend = Dezelfde vijf evenementen. Kies een andere manier om ze te zien.
demo-graph = Graaf
demo-table = Tabel
demo-calendar = Kalender
demo-chart = Grafiek
demo-event-pasta = Pastales
demo-event-truffle = Truffeldagen
demo-event-cheese = Kaasmarkt
demo-event-wine = Wijnproeverij
demo-event-dinner = Lentediner
demo-date = { $from }–{ $to } maart
demo-guests = { $guests } gasten
why-heading = Wat je daaraan hebt
why-outlives-title = Data gaat langer mee dan de app
why-outlives-text = Wat je data betekent, is erbij opgeslagen, in standaarden van het W3C. Andere software kan ze lezen, ook over jaren nog.
why-shared-title = Eén bron, veel apps
why-shared-text = Een formulier, een website en een rapport kunnen dezelfde data gebruiken, zonder export of kopie voor elk.
why-links-title = Verbonden met andere datasets
why-links-text = Alles heeft een eigen webadres. Verwijs naar een persoon of plaats in een andere dataset in plaats van die over te typen.
why-shapes-title = De editor volgt je model
why-shapes-text = Formulieren, filters en pagina's worden gemaakt van je shapes. Wijzig een shape, en ze veranderen mee.
why-standards-title = Bouw op wat er al is
why-standards-text = Importeer een vocabulaire of een standaard die anderen ook gebruiken, en voeg alleen toe wat van jezelf is.
why-insight-title = Zie wat erin zit
why-insight-text = Bewaar query's, en maak er grafieken, kaarten, tijdlijnen en tabellen van.

## The base IRI

base-iri-change = De instellingen wijzigen
metadata-edit = Metadata van de dataset wijzigen
dataset-settings = Instellingen
storage-settings-edit = Opslaginstellingen wijzigen
folder-set-up = Deze map instellen
folder-set-up-hint = Alles wat je hier maakt, krijgt een eigen webadres, dat begint met <code>{ $iri }</code>. Dat is prima om mee te beginnen. Heb je zelf een adres, of staan er al bestanden in de map die bij een adres horen? Stel het dan in onder Geavanceerd.
base-iri-hint = De Turtle-bestanden in deze map krijgen hun naam door hun pad achter de basis-IRI te zetten, en relatieve IRI's erin, zoals <code>&lt;#Shape&gt;</code>, worden ten opzichte van die naam opgelost. Hij wordt opgeslagen in <code>.config</code> in de map, zodat hij maar één keer gevraagd wordt en met de map meegaat.
base-iri-files-unchanged = Met een andere basis-IRI worden de bestanden niet gewijzigd: hun relatieve IRI's worden ten opzichte van de nieuwe basis-IRI opgelost.
choose-another-folder = Een andere map kiezen

## A SPARQL endpoint

sparql-new = Een SPARQL-endpoint koppelen
sparql-change = De koppeling wijzigen
sparql-connect-failed = Kon de grafen op het endpoint niet opvragen: { $error }

## The workspace

open-failed = Kon { $file } niet openen: { $error }
show-dataset = Dataset tonen
location =
    .aria-label = Locatie
location-dataset =
    .title = { $baseIri }, een andere graaf kiezen
location-graph =
    .aria-label = Naar een andere graaf
    .title = Naar een andere graaf

## Choosing a graph

no-models = { $kind ->
    [sparql] Er zijn nog geen benoemde grafen onder deze basis-IRI.
   *[folder] Er staan nog geen Turtle-bestanden (.ttl) in deze map.
}
data-models = Grafen
new-model = Graaf aanmaken
view-dependencies = Afhankelijkheidsgraaf
view-query = Query
download = Downloaden
download-hint = Alle grafen in een zipbestand, elk als Turtle-bestand
download-failed = De download kon niet worden gemaakt: { $error }
dependencies-show =
    .aria-label = Wat de graaf toont
dependencies-imports = Importeert
dependencies-shapes = Verbindt shapes en data
dependencies-uses = Verwijst ernaar, maar importeert het niet
dependencies-uses-imported = Verwijst ernaar, geïmporteerd via een andere graaf
dependencies-elsewhere = Grafen van buiten de dataset
new-model-hint = { $kind ->
    [sparql] Met een type wordt hij direct op het endpoint aangemaakt, leeg pas als je hem voor het eerst opslaat. Zijn IRI is de basis-IRI gevolgd door zijn pad: <code>model</code> is <code>&lt;{ $iri }&gt;</code>.
    [example] Hij blijft in het geheugen, tot de pagina herladen wordt. Zijn IRI is de basis-IRI gevolgd door zijn pad: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
   *[folder] Met een type wordt hij direct in deze map aangemaakt, leeg pas als je hem voor het eerst opslaat. Zijn IRI is de basis-IRI gevolgd door zijn pad: <code>model.ttl</code> is <code>&lt;{ $iri }&gt;</code>.
}
file-browser =
    .aria-label = Grafen in { $dataset }
tree-expand-below = <kbd>{ $key }</kbd> + klik om alles uit te klappen
file-browser-search =
    .placeholder = Zoek grafen, of kies een type…
    .aria-label = Zoek grafen, of kies een type
file-browser-types =
    .aria-label = Types grafen
file-browser-type-remove =
    .title = Niet meer alleen { $type } tonen
    .aria-label = Niet meer alleen { $type } tonen
file-browser-no-match = Geen grafen gevonden.
named-graph = Benoemde graaf
graph-kind-knowledge = Kennis
graph-kind-shapes = Shapes
graph-kind-data = Data
graph-kind-metadata = Metadata
graph-kind-visualisations = Visualisaties
file-browser-help = Wat betekenen deze types?
graph-kind-knowledge-about = Welke soorten dingen er zijn en wat de woorden betekenen, zoals “een recept heeft ingrediënten”.
graph-kind-shapes-about = Hoe de data eruit moet zien, en daarmee de formulieren om die in te vullen.
graph-kind-data-about = De dingen zelf, zoals elk recept.
graph-kind-metadata-about = Waar deze dataset over gaat en wie hem heeft gemaakt. Staat boven aan deze pagina.
graph-kind-visualisations-about = Opgeslagen query's, met de grafieken, kaarten en tabellen die ervan zijn gemaakt.
graph-rename = Hernoemen
graph-rename-title = { $name } hernoemen
graph-path = { $kind ->
    [sparql] Pad
   *[folder] Bestand, met de mappen ervoor
}
graph-rename-hint = { $count ->
    [0] Wat in de graaf staat, houdt zijn eigen IRI. De titel wijzig je op de pagina van de graaf zelf.
    [one] De graaf die ernaar verwijst, wordt ook bijgewerkt. Wat in de graaf staat, houdt zijn eigen IRI. De titel wijzig je op de pagina van de graaf zelf.
   *[other] De { $count } grafen die ernaar verwijzen, worden ook bijgewerkt, waar ze de graaf zelf noemen. Wat in de graaf staat, houdt zijn eigen IRI. De titel wijzig je op de pagina van de graaf zelf.
}
graph-exists = Er is al een graaf met die naam.
graph-delete = Verwijderen
graph-delete-title = { $name } verwijderen?
graph-delete-text = { $kind ->
    [sparql] De graaf { $path } en alles erin worden op het endpoint verwijderd. Dit kan niet ongedaan worden gemaakt.
    [example] De graaf { $path } en alles erin zijn weg tot je de pagina herlaadt.
   *[folder] Het bestand { $path } en alles erin worden uit de map verwijderd. Dit kan hier niet ongedaan worden gemaakt.
}
graph-delete-references = { $count ->
    [one] Een andere graaf verwijst naar wat erin staat, en wordt niet aangepast.
   *[other] { $count } andere grafen verwijzen naar wat erin staat, en worden niet aangepast.
}
graph-delete-failed = Niet verwijderd: { $error }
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
        [one] 1 graaf
       *[other] { $count } grafen
    }
   *[folder] { $count ->
        [one] 1 bestand
       *[other] { $count } bestanden
    }
}

## Saving

save-conflict = { $kind ->
    [sparql] Niet opgeslagen: de graaf is op het endpoint gewijzigd sinds hij geopend werd, en opslaan zou dat ongedaan maken. Je wijzigingen blijven hier bewaard; open de graaf opnieuw om de andere wijzigingen te zien.
   *[folder] Niet opgeslagen: het bestand is gewijzigd sinds het geopend werd.
}
leave-title = Verlaten zonder op te slaan?
leave-confirm = { $count ->
    [one] 1 item in deze graaf heeft wijzigingen die nog niet zijn opgeslagen. Die gaan verloren als je weggaat.
   *[other] { $count } items in deze graaf hebben wijzigingen die nog niet zijn opgeslagen. Die gaan verloren als je weggaat.
}
leave = Verlaten
leave-stay = Hier blijven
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
    [one] 1 eerdere wijziging wacht op publicatie.
   *[other] { $count } eerdere wijzigingen wachten op publicatie.
}
git-to = Naar
git-token-hint = Publiceren vraagt om een toegangstoken dat { $online } mag wijzigen, zoals een fine-grained token van GitHub met de Contents-permissie. Het wordt vergeten wanneer je dit tabblad sluit. Een browser kan een git-host niet rechtstreeks bereiken, dus je wijzigingen en het token gaan erheen via onze server, <code>{ $proxy }</code>.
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

# A saved query over an endpoint
query-label-at-endpoint = Een SPARQL-endpoint kent st:label niet. Vraag het label zelf op, bijvoorbeeld met rdfs:label.
