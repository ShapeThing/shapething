## General

loading = Laden…
close =
    .aria-label = Sluiten
cancel = Annuleren
save = Opslaan
create = Aanmaken
close-button = Sluiten
dialog-discard-title = Je wijzigingen weggooien?
dialog-discard-text = Wat je hier hebt ingevuld, is niet opgeslagen.
dialog-discard = Weggooien
dialog-keep-editing = Verder bewerken
edit = Bewerken
delete = Verwijderen
more-actions =
    .aria-label = Meer acties
    .title = Meer acties
blank-node = (blank node)
not-found-title = Pagina niet gevonden
not-found-term = Deze graaf en wat die importeert zeggen niets (meer) over:
not-found-page = Op dit adres is niets (meer) te vinden.
not-found-start = Naar de startpagina van de graaf
breadcrumb =
    .aria-label = Kruimelpad

## The data model

data-model = Datamodel
sidebar-collapse =
    .aria-label = Zijbalk verbergen
    .title = Zijbalk verbergen
sidebar-expand =
    .aria-label = Zijbalk tonen
    .title = Zijbalk tonen
named-graph = Benoemde graaf
graph-kind-knowledge = Kennis
graph-kind-shapes = Shapes
graph-kind-data = Data
graph-kind-metadata = Metadata
graph-kind-visualisations = Visualisaties
named-graph-dataset-graphs = Grafen in deze dataset
data-sidebar-title = Data
sidebar-resources = Resources
start-browsing = Begin met bladeren
sidebar-queries = Query's en grafieken
facets-title = Filters
facets-clear =
    .aria-label = Filters wissen ({ $count })
    .title = Filters wissen
facets-move-above =
    .aria-label = Filters boven de resources tonen
    .title = Filters boven de resources tonen
facets-move-column =
    .aria-label = Filters in een eigen kolom tonen
    .title = Filters in een eigen kolom tonen
data-sidebar-no-shapes = Geen shapesgraaf beschrijft deze data. Koppel er een met sh:dataGraph in een datamodel, of met sh:shapesGraph hier.
data-sidebar-no-hierarchy = De shapesgraaf heeft geen shape voor deze data: geef een node shape een target class, zoals sh:targetClass skos:Concept.
hierarchy-expand =
    .aria-label = Toon wat eronder valt
hierarchy-collapse =
    .aria-label = Verberg wat eronder valt
hierarchy-failed = Dit niveau kon niet worden geladen.
hierarchy-graph-too-many = Te veel resources om te tekenen ({ $count }). Beperk ze met de filters hierboven.
data-model-loading = Het datamodel laden…

## Perspectives and origins

perspective =
    .aria-label = Perspectief
perspective-shapes = Shapes
perspective-knowledge = Kennis
origin-managed = Beheerd
origin-imported = Geïmporteerd

## The sides of a graph that is a data model and a data graph at once

graph-lens =
    .aria-label = Welke kant van de graaf
lens-data-model = Model
lens-data = Data

## Kinds of node

kind-graph = Graaf
kind-class = Klasse
kind-shape = Shape
kind-group = Eigenschapsgroep
kind-class-and-shape = Klasse en shape
kind-property = Eigenschap
kind-query = Query
kind-bar-chart = Staafdiagram
kind-time-series = Tijdreeks
kind-matrix = Matrix
kind-calendar = Kalender
kind-timeline = Tijdlijn
kind-map = Kaart
kind-gallery = Galerij
kind-network = Netwerk
kind-table = Tabel
kind-folder = Map
kind-rule = Regel
kind-individual = Individu
kind-resource = Resource
# What the classes and the shapes in the tooltip of a resource's chip are, before their names.
described-by-knowledge = Kennis:
described-by-shapes = { $count ->
    [one] Shape:
   *[other] Shapes:
}
# The tooltip of a shape in the heading of a resource it describes.
described-by-shape = Beschreven door de shape { $shape }
described-by-shape-in = Beschreven door de shape { $shape } in { $graph }

## Search

search-open =
    .aria-label = Zoeken in het datamodel (Ctrl+K)
    .title = Zoeken in het datamodel (Ctrl+K)
search-open-data =
    .aria-label = Zoeken in de datagraaf (Ctrl+K)
    .title = Zoeken in de datagraaf (Ctrl+K)
search-open-dataset =
    .aria-label = Zoeken in alle grafen (Ctrl+K)
    .title = Zoeken in alle grafen (Ctrl+K)
search-input =
    .placeholder = Zoek klassen, shapes en meer
    .aria-label = Zoeken in het datamodel
search-input-data =
    .placeholder = Zoek resources en meer
    .aria-label = Zoeken in de datagraaf
search-input-dataset =
    .placeholder = Zoek grafen, en alles wat erin staat
    .aria-label = Zoeken in alle grafen
search-everywhere = Hele dataset doorzoeken
kind-explanation = Uitleg
search-in = in { $shape }
search-hint-move = om te bewegen
search-hint-open = om te openen
search-hint-close = om te sluiten
search-no-match = Niets komt overeen met “{ $query }”.

## Create buttons

new = Nieuw
new-title = Wat wil je maken?
new-of-class = Nieuw: { $name }
new-class-description = Een soort ding, zoals een persoon of een recept.
new-shape-description = Hoe de gegevens over iets eruit moeten zien, en het formulier ervoor.
new-property-description = Een veld van de shape, met de beperkingen ervan.
new-group-description = Een kop om eigenschappen van de shape onder te zetten.
new-folder-description = Houdt query's en grafieken bij elkaar.
new-query-description = Een opgeslagen SPARQL-query, SELECT of CONSTRUCT, met de resultaten.
new-bar-chart-description = Een getal per ding, uit een of meer query's.
new-time-series-description = Getallen door de tijd als lijnen, uit een of meer query's.
new-matrix-description = Een getal voor elk paar van twee dingen, zoals recepten en allergenen.
new-calendar-description = Gebeurtenissen op hun dag, uit een query met datums.
new-timeline-description = Periodes als balken van begin tot einde, uit een query met datums of jaartallen.
new-map-description = Plaatsen op een kaart, uit een query met coördinaten.
new-gallery-description = Kaarten met een afbeelding en een tekst, uit een query.
new-network-description = Dingen met lijnen ertussen, uit een query die er in elke rij twee verbindt.
new-table-description = De rijen van een of meer query's, in de kolommen die je kiest.
new-class = Nieuwe klasse
new-shape = Nieuwe shape
folder-move =
    .aria-label = { $label } verplaatsen
    .title = Sleep naar een andere map
folder-move-top = Zet hier neer om het uit de map te halen
folder-contents = In deze map
folder-as-table =
    .aria-label = Als tabel tonen
    .title = Als tabel tonen
folder-as-grid =
    .aria-label = Als raster tonen
    .title = Als raster tonen
folder-name = Naam
folder-type = Type
folder-description = Beschrijving
folder-empty = Er staat nog niets in deze map.
new-folder = Nieuwe map
new-group = Nieuwe groep
property-tree-move =
    .aria-label = { $label } verplaatsen
    .title = Sleep om te verplaatsen: omhoog of omlaag voor de volgorde, opzij een groep in of uit
property-tree-unused-groups = Groepen die deze shape nog niet gebruikt: sleep er een eigenschap op om die erin te zetten.
new-property = Nieuwe eigenschap
new-individual = Nieuw individu
new-query = Nieuwe query
new-bar-chart = Nieuw staafdiagram
new-time-series = Nieuwe tijdreeks
new-matrix = Nieuwe matrix
new-calendar = Nieuwe kalender
new-timeline = Nieuwe tijdlijn
new-map = Nieuwe kaart
new-gallery = Nieuwe galerij
new-network = Nieuw netwerk
new-table = Nieuwe tabel
new-rule = Nieuwe regel

## Sidebar

sidebar-filter =
    .placeholder = Klassen en shapes filteren
    .aria-label = Klassen en shapes filteren
sidebar-show = Toon
sidebar-from = Uit
sidebar-chip-knowledge = Kennis
    .title = Klassen (OWL)
sidebar-chip-shapes = Shapes
    .title = Shapes (SHACL)
sidebar-chip-managed = Beheerd
    .title = Wat het datamodel zelf declareert
sidebar-chip-imported = Geïmporteerd
    .title = Wat de imports declareren
term-deprecated = Verouderd
sidebar-status = Status
sidebar-chip-current = Actueel
    .title = Termen die niet verouderd zijn
sidebar-chip-deprecated = Verouderd
    .title = Termen met owl:deprecated of met de registerstatus Deprecated
sidebar-profile = Profiel
sidebar-chip-shaped = Met shape
    .title = Klassen waar een shape zich op richt, en eigenschappen die een property shape daarop beperkt
sidebar-chip-unshaped = Zonder shape
    .title = Klassen waar nog geen shape zich op richt, en eigenschappen die nog geen property shape beperkt
content-language = Taal van de data
content-language-all = Alle talen
sidebar-import = Import
sidebar-chips-expand =
    .title = Alle tonen
    .aria-label = Alle tonen
sidebar-chips-collapse =
    .title = Op één rij
    .aria-label = Op één rij
sidebar-prefix = Prefix
sidebar-toggle-all =
    .title = Alles aan of uit
sidebar-chip-other-prefix = Overig
    .title = IRI's buiten de namespaces van de prefixen
sidebar-view-hierarchy = Hiërarchie
sidebar-graph =
    .aria-label = Als graaf tonen
    .title = Als graaf tonen
triples-title = Triples
sidebar-settings-button =
    .aria-label = Welke filters tonen
    .title = Welke filters tonen
sidebar-settings-description = Wat de zijbalk aanbiedt, in deze browser. Een filter dat niet getoond wordt, filtert ook niet.
property-settings-button =
    .aria-label = Welke filters tonen
    .title = Welke filters tonen
property-settings-description = Wat de eigenschappenlijst van een klasse aanbiedt, in deze browser. Een filter dat niet getoond wordt, filtert ook niet.
shape-property-settings-description = Wat de eigenschappenlijst van een shape aanbiedt, in deze browser. Een filter dat niet getoond wordt, filtert ook niet.
filter-settings-filters = Filters
filter-settings-views = Weergaven
filter-setting-show = Toon
    .title = Kennis of Shapes, voor een datamodel met beide
filter-setting-from = Uit
    .title = Beheerd of geïmporteerd
filter-setting-profile = Profiel
    .title = Met of zonder shape, voor een datamodel met shapes
filter-setting-imports = Import
    .title = Per import
filter-setting-prefixes = Prefix
    .title = Per prefix
filter-setting-status = Status
    .title = Actuele of verouderde termen
filter-setting-graph = Graaf-knop
    .title = Het datamodel als graaf, in plaats van de pagina
graph-zoom-in =
    .title = Inzoomen
    .aria-label = Inzoomen
graph-zoom-out =
    .title = Uitzoomen
    .aria-label = Uitzoomen
graph-move =
    .title = Sleep om te verplaatsen
    .aria-label = Sleep om te verplaatsen
graph-open =
    .title = Openen
    .aria-label = Openen
graph-unpin =
    .title = Terug naar de automatische indeling
    .aria-label = Terug naar de automatische indeling
graph-fit =
    .title = De graaf passend maken
    .aria-label = De graaf passend maken
graph-more-properties = nog { $count }
graph-fewer-properties = minder
graph-loose = Niet verbonden in deze weergave
graph-export =
    .title = De graaf als SVG exporteren
    .aria-label = De graaf als SVG exporteren
graph-subclass-of = is een subklasse van
graph-targets = is gericht op
graph-operand = bestaat uit
graph-subjects-of = subjecten van
graph-objects-of = objecten van
graph-subjects-and-objects-of = subjecten en objecten van
sidebar-classes = Klassen
sidebar-shapes = Shapes
sidebar-classes-and-shapes = Klassen en shapes
sidebar-no-match = Niets voldoet aan het filter.
sidebar-no-classes = Nog geen klassen.
sidebar-shapes-without-class = Shapes zonder klasse
sidebar-anonymous-classes = Anonieme klassen
tree-from = Uit { $source }
tree-expand-below = <kbd>{ $key }</kbd> + klik om alles uit te klappen
tree-expand-all =
    .aria-label = Alles uitklappen
    .title = Alles uitklappen
tree-collapse-all =
    .aria-label = Alles inklappen
    .title = Alles inklappen

## Resizers

-resize-hint = Sleep om de breedte aan te passen, dubbelklik om te herstellen
resize-sidebar =
    .aria-label = Breedte van de zijbalk aanpassen
    .title = { -resize-hint }
resize-facets =
    .aria-label = Breedte van de filters aanpassen
    .title = { -resize-hint }
resize-query =
    .aria-label = Breedte van de query
    .title = { -resize-hint }
resize-list =
    .aria-label = Breedte van de lijst aanpassen
    .title = { -resize-hint }

## Tabs and lists

tab-meta = Meta
tab-properties = Eigenschappen
tab-individuals = Individuen
tab-queries = Query's
tab-rules = Regels
properties-empty = Geen property shapes.
properties-filter =
    .placeholder = Eigenschappen filteren
    .aria-label = Eigenschappen filteren
properties-no-match = Geen eigenschappen voldoen aan “{ $query }”.
queries-empty = Geen SPARQL-beperkingen.
queries-filter =
    .placeholder = Query's filteren
    .aria-label = Query's filteren
queries-no-match = Geen query's voldoen aan “{ $query }”.
rules-empty = Geen SHACL-regels.
rules-filter =
    .placeholder = Regels filteren
    .aria-label = Regels filteren
rules-no-match = Geen regels voldoen aan “{ $query }”.
complex-path = (complex pad)
class-properties-loading = Eigenschappen laden…
class-properties-empty = Geen eigenschappen met deze klasse als rdfs:domain.
class-properties-inherited = Geërfd van <superclass>{ $class }</superclass>
property-count-total = { $count } in totaal, eigen en geërfd.
property-count-class-own = { $count ->
    [one] Eén eigen: haar rdfs:domain is deze klasse.
   *[other] { $count } eigen: hun rdfs:domain is deze klasse.
}
property-count-class-inherited = { $count ->
    [one] Eén geërfd: haar domein is een superklasse, dus ze geldt hier ook.
   *[other] { $count } geërfd: hun domein is een superklasse, dus ze gelden hier ook.
}
property-count-shape-own = { $count ->
    [one] Eén eigen: de sh:property van de shape.
   *[other] { $count } eigen: de sh:property's van de shape.
}
property-count-shape-inherited = { $count ->
    [one] Eén geërfd: van een shape van een superklasse van de doelklasse, die deze nodes ook valideert. Verplaats je haar hier, dan ook daar.
   *[other] { $count } geërfd: van shapes van superklassen van de doelklasse, die deze nodes ook valideren. Verplaats je er een hier, dan ook daar.
}
class-individuals-loading = Individuen laden…
class-individuals-empty = Geen individuen van deze klasse.

## Saving

updating = Bijwerken…
saving = Opslaan…
save-changes = Graaf opslaan
changes-pending = { $count ->
    [one] 1 gewijzigd item, nog niet opgeslagen
   *[other] { $count } gewijzigde items, nog niet opgeslagen
}
discard = Wijzigingen weggooien
discard-title = { $count ->
    [one] De wijzigingen aan 1 item weggooien?
   *[other] De wijzigingen aan { $count } items weggooien?
}
discard-description = De graaf wordt weer zoals hij het laatst is opgeslagen. Dit kan niet ongedaan worden gemaakt.

## Editing

edit-title = { $label } bewerken
delete-title = { $label } verwijderen?
delete-description = Het wordt uit deze graaf verwijderd, samen met de verwijzingen ernaar in deze graaf. Andere grafen die ernaar verwijzen, worden niet aangepast.
-blank-node-unreferable = Naar een blank node uit een import kan het datamodel niet verwijzen.
enable = Inschakelen
    .title = { -blank-node-unreferable }
disable = Uitschakelen
    .title = { -blank-node-unreferable }

## Related nodes

related-shapes = Verwante shapes
related-properties = Verwante eigenschappen
used-in = Gebruikt in
also-used-in = Ook gebruikt in
targeted-class = Doelklasse
targeted-class-named = Doelklasse: { $label }

## Preview

preview-all = Voorbeeld met alle passende shapes
preview-shape = Voorbeeld
preview-scope-shape = Alleen deze shape
preview-scope-form = Het hele formulier
preview-scope-shape-description = Een formulier voor de klasse heeft ook { $count ->
    [one] 1 andere shape
   *[other] { $count } andere shapes
}:
preview-scope-form-description = Zoals een formulier voor de klasse het toont: deze shape samengevoegd met
preview-scope-form-without-description = Zoals een formulier voor de klasse het toont, zonder deze gedeactiveerde shape:
form-link = Het hele formulier
    .title = Wat een formulier voor de instanties toont: deze shapes samengevoegd
form-chip = Formulier
form-title = Formulier voor { $label }
form-intro = { $count ->
    [one] Een formulier voor een { $label } gebruikt deze shape. De eigenschappen hieronder staan gegroepeerd en geordend zoals het formulier ze toont; elke opent in de shape.
   *[other] Een formulier voor een { $label } voegt deze { $count } shapes samen. Hun eigenschappen hieronder staan gegroepeerd en geordend zoals het formulier ze toont; elke opent in de shape waar ze vandaan komt.
}
form-empty = Geen van deze shapes heeft eigenschappen.
preview-title = Voorbeeld van { $label }
preview-view = Bekijken
preview-edit = Bewerken
preview-generating = Een voorbeeld genereren…
preview-error = Kon geen voorbeeld genereren: { $error }

## The page an origin opens on


## Turtle

copy-iri =
    .aria-label = IRI kopiëren
    .title = IRI kopiëren
turtle = Turtle
turtle-title = { $label } in Turtle
turtle-copy = Kopiëren
turtle-copied = Gekopieerd
turtle-download = Downloaden
turtle-error = De Turtle kon niet worden geschreven: { $error }

## Renaming

rename = Hernoemen
    .title = Een import zegt er ook iets over: hier hernoemen zou het in tweeën splitsen.
rename-title = Hernoemen
rename-label = Nieuwe IRI
rename-help = Een volledige IRI, of een naam met een van de prefixen van het datamodel.
rename-invalid = Dit is geen IRI, en ook geen naam met een bekende prefix.
rename-taken = Deze IRI wordt al gebruikt in het datamodel of zijn imports.
rename-imported-references = { $count ->
    [one] 1 triple in de imports verwijst ernaar; die houdt de oude IRI.
   *[other] { $count } triples in de imports verwijzen ernaar; die houden de oude IRI.
}

## Specialising

create-shape = Shape maken
    .title = Maak een shape in het datamodel die zich op deze klasse richt, met de eigenschappen die je kiest
create-shape-title = Shape maken voor { $label }
create-shape-description = Elke aangevinkte eigenschap krijgt een property shape, met de beperkingen uit de ontologie.
create-shape-all = Alle eigenschappen
create-shape-own = Eigen eigenschappen
create-shape-selected = { $selected } van { $total }
create-shape-covered = { $count ->
    [one] 1 eigenschap is weggelaten: een shape voor deze klasse of een superklasse heeft die al.
   *[other] { $count } eigenschappen zijn weggelaten: een shape voor deze klasse of een superklasse heeft die al.
}
create-shape-none = Er zijn geen eigenschappen om toe te voegen: dit maakt een shape zonder eigenschappen.
profile-constrained = In het profiel: { $shapes }
profile-add = Toevoegen aan { $shape }, met de beperkingen uit de ontologie
profile-add-new = Toevoegen aan een nieuwe shape voor { $class }, met de beperkingen uit de ontologie
specialise = Specialiseren
    .title = { -blank-node-unreferable }
specialise-title = { $label } specialiseren?
specialise-description = Dit kopieert de shape, met zijn property shapes, query's en regels, naar het datamodel, waar je hem kunt aanpassen. Het origineel wordt uitgeschakeld, zodat de kopie zijn plaats inneemt.
specialise-references = { $count ->
    [one] 1 triple in de imports verwijst naar het origineel. Dat blijft zo, terwijl het nu is uitgeschakeld: daar geldt de kopie niet.
   *[other] { $count } triples in de imports verwijzen naar het origineel. Dat blijft zo, terwijl het nu is uitgeschakeld: daar geldt de kopie niet.
}

## Problems

problem-node-undefined = sh:node verwijst naar { $term }, dat nergens is gedefinieerd.
problem-group-undefined = sh:group verwijst naar { $term }, dat geen eigenschapsgroep is.
problem-class-undeclared = { $term } is geen klasse in het datamodel of zijn imports.
problem-path-undeclared = { $term } is geen eigenschap in het datamodel of zijn imports.
problem-path-not-of-class = Deze eigenschap hoort niet bij { $term }: het domein is een andere klasse.
problem-group-unused = Er zit geen property shape in deze groep.
problem-shape-unused = Deze shape heeft geen target, en geen andere shape verwijst ernaar.

## Saved queries

query-not-run = Voer de query uit om te zien wat hij vindt.
query-results = Resultaten
query-results-count = { $count ->
    [one] 1 rij
   *[other] { $count } rijen
}
query-triples-count = { $count ->
        [one] 1 triple
       *[other] { $count } triples
    }
triple-subject = Subject
triple-predicate = Predicaat
triple-object = Object
query-results-more = Toon er nog { $count }
query-text = Query
query-run = Uitvoeren
    .title = De query uitvoeren (Ctrl+Enter)
query-save = Opslaan…
query-save-title = De query opslaan
query-save-name = Naam
query-save-as = Opslaan als
query-save-as-query = Query
query-save-chart-hint = De query wordt opgeslagen, en daarna kies je wat je ervan wilt tekenen.
query-save-in = Opslaan in
query-save-new-graph = Een nieuwe graaf…
query-save-path = Pad van de nieuwe graaf
query-save-path-hint = De graaf wordt meteen aangemaakt, voor query's en grafieken.
query-running = Bezig…
query-failed = De query is mislukt: { $error }
chart-refresh = Vernieuwen
chart-empty = De query's vinden niets.
chart-no-query = Er is geen query om te tekenen, of een zonder tekst.
chart-not-mapped = Niet elke kolom die nodig is, is gekozen. Bewerk de visualisatie om ze te kiezen.
chart-query-empty = niets gevonden.
chart-unpaired = { $thing } heeft meerdere waarden voor zowel { $one } als { $other }, en niets zegt welke bij elkaar horen. Laat de CONSTRUCT-query voor elk paar een eigen subject maken.
time-series-no-dates = De kolom voor de tijd heeft geen datums.
time-series-twice = Er is meer dan één waarde voor { $time } op een lijn. Kies een kolom bij Lijnen om een lijn per ding te tekenen.
time-series-too-many = Er zijn { $count } lijnen om te tekenen; een tijdreeks heeft er hooguit { $max }.
time-series-time = Tijd
column-subject = Subject
visualisation-pick-query = Kies een query…
visualisation-no-queries = Er zijn nog geen query's
visualisation-query-gone = Een verwijderde query
visualisation-query-empty = De query heeft nog geen tekst.
visualisation-add-query = Query toevoegen
visualisation-remove-query =
    .aria-label = De query weghalen
    .title = De query weghalen
visualisation-pick-column = Kies een kolom…
visualisation-no-column = Geen
visualisation-column = { $column }
visualisation-column-example = { $column } (bijv. { $example })
visualisation-column-subject = Subject (bijv. { $example })
visualisation-column-gone = { $column } (niet in het resultaat)
visualisation-column-replaced = Was { $column }, maar die kolom heeft de query niet meer.
visualisation-preview = Voorbeeld
visualisation-nothing-fits = Geen kolom van de query heeft hier waarden voor.
chart-no-column = Het resultaat heeft geen kolom “{ $column }”.
chart-no-numbers = Het resultaat heeft geen getallen om te tekenen.
matrix-cell-twice = Het resultaat heeft meer dan één waarde voor “{ $row }” en “{ $column }”.
matrix-too-wide = Het resultaat heeft { $count } kolommen om te tekenen; een matrix heeft er hooguit { $max }.
calendar-no-dates = Het resultaat heeft geen datums om te tonen.
timeline-no-dates = De kolom voor het begin heeft geen datums.
timeline-ongoing = { $start } – nu
timeline-backwards = { $count ->
    [one] 1 rij staat
   *[other] { $count } rijen staan
} er niet op: het einde ligt voor het begin.
map-no-geo = De kolom voor de plaats heeft geen WKT of GeoJSON.
map-other-coordinates = { $count ->
    [one] 1 plaats staat
   *[other] { $count } plaatsen staan
} er niet op: de kaart kent alleen coördinaten in lengte- en breedtegraad (WGS 84, CRS84).
map-unread-colors = { $count ->
    [one] 1 kleur kon
   *[other] { $count } kleuren konden
} niet gelezen worden. Een SELECT-query op een SPARQL-endpoint geeft alleen de node van een kleur: laat die er een tekst van maken, zoals #3b82f6.
network-too-large = Het resultaat heeft { $nodes } dingen en { $lines } lijnen om te tekenen; een netwerk heeft er hooguit { $maxNodes } en { $maxLines }. Laat de query er minder vinden.
table-merge = Rijen samenvoegen
table-merge-help = Rijen van verschillende query's met dezelfde waarde in deze kolommen worden één rij.
table-columns = Kolommen
table-column-move =
    .aria-label = { $column } verplaatsen
    .title = Sleep om de volgorde van de kolommen te veranderen
table-column-heading = Kop
table-column-new = Nieuwe kolom
table-column-remove =
    .aria-label = De kolom { $column } weghalen
    .title = De kolom weghalen
table-add-column = Kolom toevoegen
table-no-select = Een tabel kan alleen een SELECT-query tonen.
table-query-unused = geen kolom van de tabel wordt met deze query gevuld.
table-not-combined = een query met BASE, FROM NAMED of meer dan één FROM kan in een tabel niet met andere gecombineerd worden.
