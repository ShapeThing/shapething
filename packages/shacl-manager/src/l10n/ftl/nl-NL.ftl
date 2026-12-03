## General

loading = Laden…
close =
    .aria-label = Sluiten
cancel = Annuleren
edit = Bewerken
delete = Verwijderen
blank-node = (blank node)
breadcrumb =
    .aria-label = Kruimelpad

## The data model

data-model = Datamodel
data-model-settings =
    .aria-label = Instellingen van het datamodel
    .title = Instellingen van het datamodel
data-model-loading = Het datamodel laden…

## Perspectives and origins

perspective =
    .aria-label = Perspectief
perspective-shapes = Shapes
perspective-knowledge = Kennis
origin-managed = Beheerd
origin-imported = Geïmporteerd

## Kinds of node

kind-class = Klasse
kind-shape = Shape
kind-group = Eigenschapsgroep
kind-class-and-shape = Klasse en shape

## Create buttons

new-class = Nieuwe klasse
new-shape = Nieuwe shape
new-group = Nieuwe groep
new-property = Nieuwe eigenschap
new-query = Nieuwe query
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
    .title = Shapes en eigenschapsgroepen (SHACL)
sidebar-chip-managed = Beheerd
    .title = Wat het datamodel zelf declareert
sidebar-chip-imported = Geïmporteerd
    .title = Wat de imports declareren
sidebar-classes = Klassen
sidebar-shapes = Shapes
sidebar-classes-and-shapes = Klassen en shapes
sidebar-no-match = Niets voldoet aan het filter.
sidebar-no-classes = Nog geen klassen.
sidebar-shapes-without-class = Shapes zonder klasse
sidebar-property-groups = Eigenschapsgroepen
sidebar-anonymous-classes = Anonieme klassen
tree-from = Uit { $source }

## Resizers

-resize-hint = Sleep om de breedte aan te passen, dubbelklik om te herstellen
resize-sidebar =
    .aria-label = Breedte van de zijbalk aanpassen
    .title = { -resize-hint }
resize-list =
    .aria-label = Breedte van de lijst aanpassen
    .title = { -resize-hint }
resize-aside =
    .aria-label = Breedte van het zijpaneel aanpassen
    .title = { -resize-hint }

## Tabs and lists

tab-meta = Meta
tab-properties = Eigenschappen
tab-queries = Query's
tab-rules = Regels
properties-empty = Geen property shapes.
properties-filter =
    .placeholder = Eigenschappen filteren
    .aria-label = Eigenschappen filteren
properties-no-match = Geen eigenschappen voldoen aan “{ $query }”.
queries-empty = Geen SPARQL-constraints.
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

## Saving

updating = Bijwerken…
saving = Opslaan…
save-changes = Wijzigingen opslaan
discard-confirm = { $count ->
    [one] 1 wijziging verwerpen? Dit kan niet ongedaan worden gemaakt.
   *[other] { $count } wijzigingen verwerpen? Dit kan niet ongedaan worden gemaakt.
}

## Editing

edit-title = { $label } bewerken
delete-title = { $label } verwijderen?
delete-description = Dit verwijdert het uit het datamodel, samen met de verwijzingen ernaar.
-blank-node-unreferable = Naar een blank node uit een import kan het datamodel niet verwijzen.
enable = Inschakelen
    .title = { -blank-node-unreferable }
disable = Uitschakelen
    .title = { -blank-node-unreferable }

## Related nodes

related-shapes = Verwante shapes
related-shapes-loading = Verwante shapes laden…
related-shapes-empty = Geen verwante shapes.
related-properties = Verwante eigenschappen
used-in = Gebruikt in
also-used-in = Ook gebruikt in
targeted-class = Doelklasse
targeted-class-named = Doelklasse: { $label }

## Preview

preview-all = Voorbeeld met alle passende shapes
preview-shape-only = Voorbeeld met alleen deze shape
preview-title = Voorbeeld van { $label }
preview-view = Bekijken
preview-edit = Bewerken
preview-generating = Een voorbeeld genereren…
preview-error = Kon geen voorbeeld genereren: { $error }

## The page an origin opens on

intro-shapes-heading = SHACL-shapes
intro-shapes = Een SHACL-shape beschrijft hoe data eruit hoort te zien: welke eigenschappen een resource van een klasse heeft, hoeveel waarden elk mag hebben en van welk type. Shapes worden gebruikt om data te valideren en om de formulieren en weergaven van de SHACL-renderer op te bouwen.
intro-knowledge-heading = Kennis in OWL en RDFS
intro-knowledge = Een ontologie, geschreven in OWL en RDFS, beschrijft wat dingen betekenen: welke klassen er zijn, welke eigenschappen ertussen bestaan en hoe ze samenhangen via subklassen, domeinen en bereiken. Waar een shape zegt hoe data eruit moet zien, zegt de ontologie wat ze betekent.
intro-sidebar-heading = In de zijbalk
intro-sidebar-shapes-hierarchy = <strong>Hiërarchie</strong>: shapes met een <code>sh:targetClass</code>, genest volgens de subklassehiërarchie van de klassen waar ze op gericht zijn.
intro-sidebar-shapes-other = <strong>Overige shapes</strong>: shapes zonder doelklasse, vaak hergebruikt door andere shapes via <code>sh:node</code>.
intro-sidebar-shapes-groups = <strong>Eigenschapsgroepen</strong>: de onderdelen waarin een formulier is verdeeld. Een groep verzamelt property shapes uit elke shape.
intro-sidebar-knowledge-hierarchy = <strong>Hiërarchie</strong>: klassen met een naam, genest volgens <code>rdfs:subClassOf</code>.
intro-sidebar-knowledge-anonymous = <strong>Anonieme klassen</strong>: klasse-expressies zonder IRI, zoals restricties en <code>owl:unionOf</code>-lijsten.
intro-sidebar-pick = Kies een item in de zijbalk om alles te zien wat erover gezegd wordt.
intro-empty-heading = Een leeg datamodel
intro-empty = Hier is nog niets gedeclareerd. Begin met <link>het datamodel te beschrijven</link> en de ontologieën en shapes te kiezen die het importeert, of maak een shape of klasse met de knoppen in de zijbalk.
intro-managed-heading = Wat beheerd betekent
intro-managed = Beheerd is wat dit datamodel zelf declareert, in zijn eigen graph <code>{ $graph }</code>. Dit is het deel waar je aan werkt: het kan hier bewerkt en aangevuld worden, en elke wijziging wordt aan de applicatie gegeven om op te slaan.
intro-imported-heading = Wat geïmporteerd betekent
intro-imported = Geïmporteerd is wat het datamodel uit andere bronnen haalt via <code>owl:imports</code>, zoals gepubliceerde standaarden en applicatieprofielen. Het wordt alleen-lezen getoond: het verandert alleen waar het gepubliceerd is. Imports worden in de browser bewaard, zodat ze de volgende keer snel laden.
intro-imported-cached = (uit de browsercache)
intro-imports-none = Dit datamodel importeert niets.
intro-imports-failed = Deze imports konden niet geladen worden:
