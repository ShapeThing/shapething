
## De pagina's die de klassen uitleggen die de manager kent (about/topics.ts). In -intro en about-history-*
## begint een lege regel een alinea; in -uses is elke regel een punt. `code`, [een link](naar een onderwerp).

about-title = De bouwstenen
about-all =
    .aria-label = Alle bouwstenen
about-all-open = Alle bouwstenen
about-overview = Overzicht
about-intro =
    Alles in de manager is gemaakt van een klein aantal bouwstenen. Een ontologie zegt welke soorten dingen er zijn, shapes zeggen hoe de gegevens daarover eruit moeten zien, de data beschrijft de dingen zelf, en query's en visualisaties laten zien wat erin zit.

    Kies er een om te lezen wat het is en wat je ermee kunt. Je komt er ook door op het type vóór de titel van een pagina te klikken.
about-group-knowledge = Kennis: OWL en RDF Schema
about-group-knowledge-intro = Wat de woorden betekenen. Een [ontologie](ontology) benoemt de soorten dingen in je kennisgebied, als [klassen](class), en de eigenschappen die ze beschrijven en verbinden. Begin hier om termen af te spreken, of importeer een ontologie die ze al heeft.
about-group-shapes = Shapes: SHACL
about-group-shapes-intro = Hoe de gegevens eruit moeten zien. Een [node shape](node-shape) zegt welke velden een ding heeft, en welke waarden daarin mogen. De manager gebruikt shapes om gegevens te controleren, en om de formulieren te maken waarmee je ze bewerkt.
about-group-data = Data
about-group-data-intro = De dingen zelf: dit recept, die kok. Een [datagraaf](data-graph) bevat wat erover bekend is, in de woorden van een ontologie en in de vorm die de shapes vragen. De grafen van een project vormen samen een [dataset](dataset), met een beschrijving van wie hem gemaakt heeft en hoe je hem mag gebruiken.
about-group-visualisations = Query's en visualisaties
about-group-visualisations-intro = Wat er in de data zit. Een [query](query) stelt een vraag aan je grafen, en een visualisatie laat het antwoord zien, bijvoorbeeld als tabel, grafiek of kaart. Ze worden bewaard in een eigen graaf, en laten de data zien zoals die nu is.
about-uses = Wat je ermee kunt
about-example = Voorbeeld
about-history = Een beetje geschiedenis
about-stack = Waar het in de stapel zit
about-stack-all = De stapel standaarden
about-related = Verwant
about-specs = De standaard
about-columns = Wat het van een query nodig heeft
about-column = Kolom
about-column-for = Waarvoor het is
about-column-values = Waarden
about-column-optional = optioneel
about-kind-text = tekst
about-kind-number = een getal
about-kind-date = een datum of een jaartal
about-kind-day = een datum met een dag
about-kind-geo = een plaats (WKT of GeoJSON)
about-kind-color = een kleur
about-kind-icon = de naam van een icoon
about-kind-image = het adres van een afbeelding
about-kind-thing = een ding (een IRI)

about-stack-intro = Het semantisch web is een stapel open standaarden van het W3C. Je hebt ze niet allemaal tegelijk nodig: elke standaard voegt iets toe aan wat eronder ligt.
about-layer-iri = Geeft elk ding een naam die uniek is in de wereld, en eruitziet als een webadres.
about-layer-rdf = Zegt dingen in uitspraken van drie delen, subject, predicaat en object, die samen een graaf vormen.
about-layer-rdfs = Voegt klassen en eigenschappen toe, en hiërarchieën van beide.
about-layer-owl = Voegt logica toe: wat waaruit volgt, en wat niet allebei waar kan zijn.
about-layer-sparql = Stelt vragen aan een graaf, en maakt nieuwe grafen van de antwoorden.
about-layer-shacl = Controleert of een graaf de vorm heeft die je verwacht, en beschrijft de formulieren om hem te bewerken.

about-history-rdf =
    In 1998 beschreef Tim Berners-Lee, de uitvinder van het web, een plan voor een web van gegevens die ook computers kunnen lezen: het semantisch web. RDF, het Resource Description Framework, werd het fundament. De eerste versie was in 1999 een W3C-standaard.

    Daarna kwam RDF Schema, om te zeggen welke klassen en eigenschappen er zijn. Beide werden in 2004 samen gestandaardiseerd. RDF 1.1 uit 2014 maakte Turtle, de notatie van de voorbeelden hier, officieel.
about-history-owl =
    OWL, de Web Ontology Language, komt voort uit twee onderzoeksprojecten van rond 2000: DAML in de Verenigde Staten en OIL in Europa. Die werden samengevoegd tot DAML+OIL, en dat werd OWL, een W3C-standaard sinds 2004. OWL 2, de versie die nu gebruikt wordt, is uit 2009.

    Het fundament is beschrijvingslogica, een tak van de logica om over categorieën te redeneren. Daarom gaat OWL uit van een open wereld: wat er niet staat is onbekend, niet onwaar. OWL trekt conclusies uit gegevens, maar keurt onvolledige gegevens niet af. Daar is SHACL voor.
about-history-shacl =
    Lang had het semantisch web goede manieren om gegevens betekenis te geven, maar geen standaard om ze te controleren. Iedereen die gegevens uitwisselde had die nodig, en er ontstonden verschillende oplossingen, zoals SPIN, Resource Shapes en ShEx.

    Vanaf 2014 maakte een W3C-werkgroep van die ideeën SHACL, de Shapes Constraint Language, een standaard sinds 2017. Anders dan OWL kijkt SHACL naar de gegevens zoals ze zijn: een verplichte waarde die ontbreekt is een fout. Shapes bleken ook een goede beschrijving van een formulier, en zo gebruikt de manager ze.
about-history-sparql =
    SPARQL is de querytaal van RDF, en een W3C-standaard sinds 2008. De naam is een grapje op zichzelf: SPARQL Protocol and RDF Query Language. Het lijkt op SQL, maar in plaats van tabellen te koppelen teken je een patroon, en de query vindt elke plek in de graaf waar het past.

    SPARQL 1.1 uit 2013 voegde tellen en andere berekeningen toe, subquery's, het wijzigen van gegevens, en vragen aan meerdere databases tegelijk.
about-history-dcat =
    DCAT, de Data Catalog Vocabulary, is gemaakt om overheden hun open data op dezelfde manier te laten beschrijven, zodat de ene catalogus de datasets van de andere kan overnemen. Het is een W3C-standaard sinds 2014, met een derde versie uit 2024.

    Veel landen hebben er een profiel van: hetzelfde vocabulaire met afspraken over wat verplicht is. DCAT-AP is het Europese, en DCAT-AP-NL het Nederlandse.

## Kennis

about-owl = OWL
about-owl-short = De taal om te zeggen wat woorden betekenen
about-owl-intro =
    OWL, de Web Ontology Language, is een taal om te beschrijven wat de woorden in je gegevens betekenen. Je schrijft er een [ontologie](ontology) in: welke soorten dingen er zijn, als [klassen](class), en de eigenschappen die ze verbinden, zoals een [objecteigenschap](object-property) of een [datatype-eigenschap](datatype-property).

    Wat je opschrijft heeft een precieze betekenis, dus een programma kan er conclusies uit trekken. Als elke soep een gerecht is, en dit is een soep, dan is het een gerecht, ook als niemand dat gezegd heeft. Een programma dat dit doet heet een reasoner.

    OWL controleert niet of gegevens compleet zijn. Een gerecht zonder ingrediënt is voor OWL niet fout: het ingrediënt is alleen nog niet bekend. Om er een te vragen gebruik je [SHACL](shacl). De twee gaan goed samen: OWL zegt wat een gerecht is, SHACL wat je van elk gerecht wilt weten.
about-owl-uses =
    Spreek de woorden van je kennisgebied af, in een vorm die mensen en computers kunnen lezen.
    Bouw voort op ontologieën die anderen hebben gemaakt, en verbind je gegevens met die van hen.
    Zet klassen en eigenschappen in een hiërarchie, van algemeen naar precies.
    Zeg wat niet allebei waar kan zijn, zoals een gerecht dat ook een persoon is, zodat een reasoner tegenstrijdigheden vindt.
    Beschrijf een klasse met haar eigenschappen, met een [restrictie](restriction).
    Begin er je shapes mee: Shape maken op de pagina van een klasse maakt een [node shape](node-shape) van wat de ontologie zegt.

about-ontology = Ontologie
about-ontology-short = De woorden van een kennisgebied, en wat ze betekenen
about-ontology-intro =
    Een ontologie beschrijft een kennisgebied: welke soorten dingen er zijn, hoe ze samenhangen, en wat elk woord betekent. Het is een afspraak die mensen kunnen lezen en computers kunnen gebruiken.

    In de manager is een ontologie een graaf met [klassen](class) en eigenschappen. Ze zegt niets over de vorm die gegevens moeten hebben; daar is een [shapesgraaf](shapes-graph) voor.
about-ontology-uses =
    Bouw een hiërarchie van klassen, en geef elke klasse haar eigenschappen.
    Importeer een andere ontologie met `owl:imports`, en bouw voort op de termen daarvan in plaats van ze opnieuw te bedenken.
    Geef haar een naam, een beschrijving en een versie, zodat anderen weten wat ze gebruiken.
    Declareer prefixen, die de IRI's in de graaf kort en leesbaar maken.

about-class = Klasse
about-class-short = Een soort ding, zoals een gerecht of een persoon
about-class-intro =
    Een klasse is een soort ding, zoals een gerecht, een persoon of een gebouw. De dingen van die soort zijn haar instanties.

    Een klasse zegt wat iets is, niet welke velden het moet hebben. In OWL is een klasse een verzameling: een subklasse is een kleinere verzameling daarin, dus elke soep is ook een gerecht.
about-class-uses =
    Zet haar onder een andere klasse met `rdfs:subClassOf`. Alles wat voor de bovenliggende klasse geldt, geldt ook voor haar.
    Geef haar eigenschappen, op het tabblad Eigenschappen. Die van de klassen erboven erft ze.
    Zeg hoe ze zich verhoudt tot andere klassen: gelijk aan een andere, nooit samen met een andere, of een combinatie van meerdere.
    Beschrijf haar preciezer met [restricties](restriction).
    Maak er een [node shape](node-shape) voor met Shape maken. Wat de ontologie over de eigenschappen zegt, worden de eerste beperkingen.

about-rdfs-class = Klasse (RDF Schema)
about-rdfs-class-short = De oudere en eenvoudigere soort klasse
about-rdfs-class-intro =
    Een klasse van RDF Schema is een soort ding, net als een [OWL-klasse](class). RDF Schema is de oudste en eenvoudigste van de twee: het heeft klassen, subklassen en eigenschappen, maar geen logica om ze mee te combineren.

    Veel bekende vocabulaires gebruiken alleen RDF Schema, omdat ze niet meer nodig hebben. Elke OWL-klasse is ook een RDF Schema-klasse, dus je kunt ze samen gebruiken.
about-rdfs-class-uses =
    Zet haar onder een andere klasse met `rdfs:subClassOf`.
    Geef haar eigenschappen, op het tabblad Eigenschappen.
    Maak er een [node shape](node-shape) voor, precies zoals voor een OWL-klasse.
    Maak er een OWL-klasse van door het type te wijzigen, als je er meer over wilt zeggen.

about-rdf-property = Eigenschap (RDF)
about-rdf-property-short = Verbindt een ding met een waarde, van welke soort ook
about-rdf-property-intro =
    Een eigenschap verbindt een ding met een waarde: een gerecht met de kok, of een gerecht met het aantal porties. Het is het middelste deel van elke uitspraak in RDF.

    `rdf:Property` is de algemeenste soort. Die zegt niet of de waarde een ander ding is, of een tekst of getal. Een nieuwe eigenschap in de manager begint zo, en OWL heeft preciezere soorten.
about-rdf-property-uses =
    Zeg met `rdfs:domain` van welke klasse ze is, en met `rdfs:range` wat de waarden zijn.
    Zet haar onder een andere eigenschap met `rdfs:subPropertyOf`.
    Wijzig het type in een [objecteigenschap](object-property) of een [datatype-eigenschap](datatype-property) om preciezer te zijn.
    Gebruik haar in een [property shape](property-shape) om er in gegevens naar te vragen.

about-object-property = Objecteigenschap
about-object-property-short = Verbindt een ding met een ander ding
about-object-property-intro =
    Een objecteigenschap verbindt een ding met een ander ding, zoals een gerecht met een ingrediënt. Omdat de waarde een eigen IRI heeft, kun je die volgen en meer te weten komen: dat maakt van gegevens een graaf.

    Is de waarde een tekst, een getal of een datum? Dan is het een [datatype-eigenschap](datatype-property).
about-object-property-uses =
    Zeg met `rdfs:domain` en `rdfs:range` welke klassen ze verbindt.
    Noem het omgekeerde met `owl:inverseOf`, zoals heeft ingrediënt en is ingrediënt van.
    Geef haar [kenmerken](property-characteristics), zoals transitief of symmetrisch.
    Zet haar onder een algemenere eigenschap met `rdfs:subPropertyOf`.
    Gebruik haar in een [property shape](property-shape), waar het formulier de dingen van de klasse aanbiedt om uit te kiezen.

about-datatype-property = Datatype-eigenschap
about-datatype-property-short = Geeft een ding een tekst, een getal of een datum
about-datatype-property-intro =
    Een datatype-eigenschap geeft een ding een letterlijke waarde: een tekst, een getal, een datum, of ja of nee. Daar houdt het op: anders dan de waarde van een [objecteigenschap](object-property) heeft die waarde zelf niets meer te vertellen.

    Wat voor waarde het is, zeg je met een datatype, meestal een uit XML Schema zoals `xsd:integer` of `xsd:date`.
about-datatype-property-uses =
    Zeg met `rdfs:domain` van welke klasse ze is, en met `rdfs:range` welk datatype de waarden hebben.
    Maak haar functioneel, zodat elk ding er hoogstens één waarde voor heeft.
    Gebruik haar in een [property shape](property-shape), waar het datatype bepaalt welk veld het formulier toont, zoals een datumkiezer.

about-annotation-property = Annotatie-eigenschap
about-annotation-property-short = Een label, een toelichting of een notitie voor mensen
about-annotation-property-intro =
    Een annotatie-eigenschap is voor opmerkingen: een label, een toelichting, een redactionele notitie. Ze is bedoeld voor mensen en telt niet mee bij het redeneren, dus je kunt alles opschrijven zonder te veranderen wat de ontologie betekent.

    `rdfs:label` en `rdfs:comment` zijn de bekendste. Een ontologie-eigenschap (`owl:OntologyProperty`) is verwant: die zegt iets over een ontologie als geheel, zoals `owl:imports`.
about-annotation-property-uses =
    Voeg notities toe aan klassen, eigenschappen en de ontologie zelf, in meer dan één taal.
    Leg vast waar een definitie vandaan komt, of wie erover besloten heeft.
    Maak een eigenschap voor je eigen opmerkingen door haar dit type te geven.

about-property-characteristics = Kenmerken van eigenschappen
about-property-characteristics-short = Hoe een eigenschap zich gedraagt, zoals twee kanten op werken
about-property-characteristics-intro =
    OWL kan zeggen hoe een eigenschap zich gedraagt. Een programma dat met OWL redeneert, vindt daarmee uitspraken die niemand heeft opgeschreven, of merkt een tegenspraak op.

    Een kenmerk is een extra type, naast [objecteigenschap](object-property) of [datatype-eigenschap](datatype-property). Een eigenschap kan er meerdere hebben.
about-property-characteristics-uses =
    Functioneel: een ding heeft hoogstens één waarde, zoals een geboortedatum. Shape maken maakt er `sh:maxCount 1` van.
    Invers functioneel: een waarde hoort bij hoogstens één ding, zoals een paspoort.
    Transitief: het werkt door. Wat deel is van een deel, is ook deel van het geheel.
    Symmetrisch: het geldt beide kanten op, zoals smaakt goed bij.
    Asymmetrisch: het geldt nooit beide kanten op, zoals is ouder van.
    Reflexief: elk ding heeft het met zichzelf.
    Irreflexief: niets heeft het met zichzelf.

about-restriction = Restrictie
about-restriction-short = Een klasse beschreven met eigenschappen, niet met een naam
about-restriction-intro =
    Een restrictie is een klasse die beschreven is met haar eigenschappen in plaats van met een naam: alles wat minstens één ingrediënt heeft, of alles waarvan alle ingrediënten vegetarisch zijn.

    Meestal heeft ze geen naam, en beschrijft ze een klasse die er wel een heeft. De term is wat misleidend: OWL keurt er geen gegevens mee af, maar trekt er conclusies uit. Gebruik een [property shape](property-shape) om gegevens te controleren.
about-restriction-uses =
    Sommige (`owl:someValuesFrom`): minstens één waarde is van deze klasse.
    Alleen (`owl:allValuesFrom`): alle waarden zijn van deze klasse.
    Waarde (`owl:hasValue`): een van de waarden is precies deze.
    Aantal: minstens, hoogstens of precies een aantal waarden.
    Zet er een klasse onder met `rdfs:subClassOf`, of zeg dat ze gelijk zijn met `owl:equivalentClass`.
    Shape maken vertaalt de restricties op een klasse naar beperkingen van de shape.

about-individual = Benoemd individu
about-individual-short = Eén bepaald ding, met een eigen IRI
about-individual-intro =
    Een individu is één bepaald ding, terwijl een [klasse](class) een soort ding is. Een benoemd individu is er een met een eigen IRI.

    In een ontologie zijn individuen meestal vaste waarden die bij de afspraak zelf horen, zoals de diëten waar een gerecht in past. Dingen waar er veel van zijn, zoals de gerechten, staan beter in een [datagraaf](data-graph).
about-individual-uses =
    Maak er een op het tabblad Individuen van de klasse.
    Bied een vaste lijst waarden aan om uit te kiezen, dezelfde voor iedereen die de ontologie gebruikt.
    Zeg dat twee IRI's hetzelfde ding zijn met `owl:sameAs`, of juist niet met `owl:differentFrom`.

## Shapes

about-shacl = SHACL
about-shacl-short = De taal om te zeggen hoe gegevens eruit moeten zien
about-shacl-intro =
    SHACL, de Shapes Constraint Language, is een taal om te beschrijven hoe gegevens eruit moeten zien. Je schrijft er shapes in: een [node shape](node-shape) zegt over welke dingen hij gaat, en zijn [property shapes](property-shape) zeggen welke waarden die hebben, hoeveel, en van welke soort.

    Een validator legt gegevens naast de shapes en maakt een rapport: wat er fout is, waar, en waarom. De shapes zijn zelf ook RDF, dus je bewaart, deelt en bevraagt ze net als de gegevens.

    SHACL wordt vaak verward met [OWL](owl), maar doet iets anders. OWL zegt wat woorden betekenen en trekt conclusies, SHACL controleert de gegevens die er zijn. Moet een gerecht een ingrediënt hebben en heeft het er geen, dan is dat in SHACL een fout. Je kunt SHACL zonder ontologie gebruiken, maar samen zijn ze sterker.
about-shacl-uses =
    Controleer gegevens voordat je ze publiceert, of als je ze van iemand anders krijgt.
    Maak formulieren: de manager bouwt het formulier van een ding uit de shapes, met een veld voor elke eigenschap.
    Spreek met anderen af welke gegevens je uitwisselt, in een [shapesgraaf](shapes-graph) waarmee beide kanten kunnen controleren.
    Maak een profiel van een standaard: dezelfde woorden, met strengere regels.
    Controleer wat verder gaat dan één veld met een [SPARQL-beperking](sparql-constraint).
    Voeg toe wat uit de gegevens volgt met [regels](rule).

about-shapes-graph = Shapesgraaf
about-shapes-graph-short = De regels voor de gegevens, bij elkaar
about-shapes-graph-intro =
    Een shapesgraaf bevat de regels voor gegevens: welke velden een ding heeft, welke verplicht zijn, en wat erin hoort. Die regels zijn [node shapes](node-shape) met [property shapes](property-shape).

    Een [ontologie](ontology) zegt wat woorden betekenen, een shapesgraaf wat je in één situatie van de gegevens verwacht. Bij dezelfde ontologie kunnen dus meerdere shapesgrafen horen: een strenge om te publiceren, en een soepele om gegevens in te voeren.
about-shapes-graph-uses =
    Koppel hem aan de data waar hij voor is, hier met `sh:dataGraph` of in de [datagraaf](data-graph) met `sh:shapesGraph`. De manager toont en bewerkt die data dan met deze shapes.
    Importeer een andere shapesgraaf, en voeg alleen toe of schakel alleen uit wat anders is. Zo maak je een profiel van een standaard.
    Gebruik één graaf als ontologie en shapesgraaf tegelijk, voor een klein model.
    Wissel hem uit: elke SHACL-validator kan er gegevens mee controleren.

about-node-shape = Node shape
about-node-shape-short = Hoe de gegevens over één ding eruitzien
about-node-shape-intro =
    Een node shape beschrijft hoe de gegevens over één ding eruit moeten zien. Hij zegt over welke dingen hij gaat, zijn doel, en welke eigenschappen die hebben.

    In de manager is een node shape ook het formulier: elke [property shape](property-shape) erin is een veld.
about-node-shape-uses =
    Richt hem op een klasse met `sh:targetClass`, op bepaalde dingen, of op alles wat een eigenschap heeft.
    Voeg velden toe op het tabblad Eigenschappen, en sleep ze in de volgorde van het formulier.
    Combineer shapes: deze shape en die, een van meerdere shapes, of juist die niet.
    Sluit hem met `sh:closed`, zodat een eigenschap die er niet in staat een fout is.
    Bekijk het formulier met Voorbeeld, met gegenereerde voorbeelddata.
    Specialiseer een geïmporteerde shape: je krijgt een kopie om aan te passen, en het origineel wordt uitgeschakeld.
    Voeg [query's](sparql-constraint) en [regels](rule) toe voor wat je niet met velden kunt zeggen.

about-property-shape = Property shape
about-property-shape-short = Eén veld: hoeveel waarden, en welke
about-property-shape-intro =
    Een property shape gaat over één eigenschap van een ding: welke, hoeveel waarden die mag hebben, en waaraan die moeten voldoen. Hij hoort bij een [node shape](node-shape).

    In een formulier is het een veld. De naam is het label, de beschrijving de hulptekst, en de beperkingen bepalen welk invoerveld en welke foutmeldingen je krijgt.
about-property-shape-uses =
    Kies de eigenschap met `sh:path`. Een pad kan ook verder gaan, naar een waarde van een waarde, of terug.
    Maak hem verplicht met `sh:minCount 1`, of sta één waarde toe met `sh:maxCount 1`.
    Zeg welke waarden mogen: een datatype, dingen van een klasse, een lijst om uit te kiezen, een patroon, of een kleinste en grootste waarde.
    Kies hoe hij getoond en bewerkt wordt, met een viewer en een editor.
    Geef hem een rol, zoals het label of de afbeelding van een ding. De rest van de manager gebruikt die ook, in lijsten, zoeken en visualisaties.
    Zet hem onder een kop met een [eigenschapsgroep](property-group).
    Schrijf de melding die mensen krijgen als een waarde niet klopt.

about-property-group = Eigenschapsgroep
about-property-group-short = Een kop in een formulier, met de velden eronder
about-property-group-intro =
    Een eigenschapsgroep is een kop in een formulier met de velden eronder die bij elkaar horen. Hij verandert alleen hoe een formulier eruitziet: hij zegt niets over de gegevens, en een validator slaat hem over.
about-property-group-uses =
    Sleep er eigenschappen naartoe op het tabblad Eigenschappen van een [node shape](node-shape).
    Zet de groepen op volgorde, zodat de belangrijkste velden bovenaan staan.
    Zet een groep in een andere, om een lang formulier leesbaarder te maken.
    Gebruik dezelfde groep in meerdere shapes: hun velden komen bij elkaar als één formulier beide heeft.

about-sparql-constraint = SPARQL-beperking
about-sparql-constraint-short = Een controle waar een query voor nodig is
about-sparql-constraint-intro =
    Het meeste wat je wilt controleren kun je zeggen met een [property shape](property-shape). Een SPARQL-beperking is voor de rest: een vergelijking tussen meerdere eigenschappen, of een voorwaarde aan hoe dingen verbonden zijn.

    Het is een query die zoekt wat er fout is. Elke rij die hij vindt is een fout, en `$this` erin is het ding dat gecontroleerd wordt.
about-sparql-constraint-uses =
    Vergelijk waarden, zoals een einde dat voor het begin ligt.
    Controleer iets over meerdere dingen samen, zoals een code die twee keer gebruikt is.
    Schrijf met `sh:message` een melding die zegt wat er fout is en hoe je het oplost.
    Maak er een waarschuwing van in plaats van een fout met `sh:severity`.

about-rule-short = Voegt toe wat uit de gegevens volgt
about-rule-intro =
    Een regel voegt uitspraken toe aan de gegevens die volgen uit wat er staat. Waar een beperking zegt wat er fout is, zegt een regel wat er nog meer waar is.

    Er zijn twee soorten. Een tripleregel (`sh:TripleRule`) maakt één uitspraak, van een subject, een predicaat en een object. Een SPARQL-regel (`sh:SPARQLRule`) maakt ze met een CONSTRUCT-query. Regels staan in een uitbreiding van SHACL, dus niet elk SHACL-programma voert ze uit.
about-rule-uses =
    Leid een klasse of een waarde af, zodat niemand die hoeft in te voeren: een gerecht dat in twintig minuten klaar is, is een snel gerecht.
    Voer hem alleen uit voor dingen die aan een voorwaarde voldoen, met `sh:condition`.
    Voer regels in een bepaalde volgorde uit met `sh:order`, als de ene op de andere voortbouwt.
    Zet er een uit met `sh:deactivated` zonder hem te verwijderen.

## Data

about-data-graph = Datagraaf
about-data-graph-short = De dingen zelf: gerechten, restaurants, mensen
about-data-graph-intro =
    Een datagraaf bevat de dingen zelf: de gerechten, de restaurants, de mensen. Een [ontologie](ontology) geeft hun klassen en eigenschappen betekenis, en een [shapesgraaf](shapes-graph) zegt hoe ze eruit moeten zien.

    Je kunt met alleen data beginnen. Met shapes heb je veel meer aan de manager, want daar maakt die de formulieren, lijsten en filters van.
about-data-graph-uses =
    Koppel hem aan zijn shapes met `sh:shapesGraph`. De dingen erin krijgen dan leesbare pagina's, en formulieren om ze te bewerken.
    Loop erdoorheen als boom of als graaf, en maak de selectie kleiner met filters.
    Verwijs naar dingen in een andere graaf: een IRI betekent overal hetzelfde.
    Stel er vragen aan met een [query](query), en toon de antwoorden in een visualisatie.

about-dataset = Dataset
about-dataset-short = Een verzameling gegevens, en wie die gemaakt heeft
about-dataset-intro =
    Een dataset is een verzameling gegevens die als één geheel gepubliceerd of beheerd wordt. De beschrijving zegt wat erin zit, wie hem gemaakt heeft, en wat je ermee mag.

    In de manager vormen de grafen van een project samen een dataset. Wat hem beschrijft is een graaf op zich, de metadata, en de pagina van de dataset toont die bovenaan.
about-dataset-uses =
    Geef de dataset een titel en een beschrijving. De titel is dan zijn naam in de manager.
    Zeg wie hem publiceert, zodat anderen weten bij wie ze moeten zijn.
    Gebruik dezelfde beschrijving voor een datacatalogus: die leest DCAT.
    Beschrijf andere datasets, in een [datagraaf](data-graph) die een catalogus is.

## Queries en visualisaties

about-visualisation-graph = Visualisatiegraaf
about-visualisation-graph-short = Waar query's en visualisaties bewaard worden
about-visualisation-graph-intro =
    Een visualisatiegraaf bevat opgeslagen [query's](query) en de grafieken, kaarten en tabellen die ervan gemaakt zijn, in [mappen](folder). Hij heeft zelf geen data: hij laat zien wat er in de andere grafen van de dataset staat.

    Deze klassen komen niet uit een W3C-standaard maar van ShapeThing zelf. Toch zijn ze als RDF opgeslagen, in dezelfde dataset als de rest.
about-visualisation-graph-uses =
    Bewaar de vragen die je vaker aan de data stelt.
    Toon een antwoord in een vorm die erbij past, van een [tabel](table) tot een [kaart](map).
    Declareer de prefixen voor de query's één keer, op de pagina van de graaf.
    Link naar een visualisatie: elke heeft een eigen adres.

about-folder-short = Houdt bij elkaar wat bij elkaar hoort
about-folder-intro =
    Een map houdt query's en visualisaties bij elkaar die bij elkaar horen. Een map kan in een andere map staan.
about-folder-uses =
    Sleep er query's, visualisaties en mappen naartoe in de zijbalk.
    Bekijk op de pagina wat erin zit, als tabel of als raster.
    Maak er meteen iets nieuws in, met Nieuw op de pagina.

about-query-short = Een vraag aan de data, opgeslagen onder een naam
about-query-intro =
    Een query is een vraag aan de data, geschreven in SPARQL en opgeslagen onder een naam. De pagina voert hem uit en toont het resultaat. Hij werkt op de grafen van de dataset zoals ze opgeslagen zijn.

    Er zijn twee soorten. Een SELECT-query geeft een tabel, met een kolom per variabele. Een CONSTRUCT-query geeft een nieuwe graaf. Elke visualisatie tekent het resultaat van een query.
about-query-uses =
    Schrijf hem met hulp: de editor vult klassen, eigenschappen en waarden uit de data aan.
    Gebruik `st:label(?ding)` voor de naam van een ding, in de taal van de pagina.
    Stel hem aan alle grafen, of alleen aan die je noemt met `FROM`.
    Gebruik dezelfde query voor meerdere visualisaties: pas hem één keer aan, en ze volgen allemaal.

about-bar-chart-short = Vergelijkt een getal tussen dingen
about-bar-chart-intro =
    Een staafdiagram vergelijkt een getal tussen dingen: de gerechten van elke keuken, of de plaatsen van elk restaurant. Hoe langer de staaf, hoe hoger het getal.

    Het werkt het best met een beperkt aantal staven. Voor getallen door de tijd is een [tijdreeks](time-series) duidelijker.
about-bar-chart-uses =
    Sorteer de staven met `ORDER BY` in de query: ze worden in die volgorde getekend.
    Voeg een tweede query toe om te vergelijken. Staven met hetzelfde label komen bij elkaar, elke query in een eigen kleur.
    Laat de kleine weg met `LIMIT` als er te veel staven zijn.

about-time-series-short = Hoe getallen veranderen door de tijd
about-time-series-intro =
    Een tijdreeks laat zien hoe getallen veranderen door de tijd, als een lijn. Zo zie je makkelijk een stijging, een daling of een patroon dat elk jaar terugkomt.

    De tijd kan een jaar, een maand, een datum, of een datum met een tijd zijn.
about-time-series-uses =
    Teken een lijn per ding, zoals per restaurant, door een kolom voor de lijnen te kiezen.
    Vergelijk verschillende getallen door voor elk een query toe te voegen. Er kunnen hoogstens acht lijnen zijn.
    Tel op in de query, bijvoorbeeld per maand, als er te veel punten zijn om te lezen.

about-matrix-short = Een getal voor elk paar van twee dingen
about-matrix-intro =
    Een matrix heeft een getal voor elk paar van twee dingen, zoals elk gerecht en elk allergeen. Het ene staat in de rijen en het andere in de kolommen, en hoe hoger het getal, hoe sterker de kleur.

    Hij laat goed patronen en gaten zien: ook een cel die leeg blijft zegt iets.
about-matrix-uses =
    Tel in de query hoe vaak twee dingen samen voorkomen.
    Kies de volgorde van de rijen met `ORDER BY`. De kolommen staan op naam, of op tijd als het datums zijn.
    Draai rijen en kolommen om door de kolommen andersom te kiezen. Er kunnen hoogstens zestig kolommen zijn.

about-calendar-short = Gebeurtenissen op hun dag
about-calendar-intro =
    Een kalender toont gebeurtenissen op hun dag, per maand, per week of als agenda. Hij opent op de huidige maand, of bij de volgende gebeurtenis als er deze maand geen is.

    Gebruik hem als de dag ertoe doet. Voor periodes van maanden of jaren geeft een [tijdlijn](timeline) een beter overzicht.
about-calendar-uses =
    Toon alles met een datum: kooklessen, deadlines, verjaardagen.
    Geef ook een einde, voor wat langer dan een dag duurt of een eindtijd heeft.
    Kies waar een gebeurtenis naar linkt, om de pagina van het ding te openen.

about-timeline-short = Periodes van begin tot einde, en wat overlapt
about-timeline-intro =
    Een tijdlijn toont periodes als balken van begin tot einde, onder elkaar op één as. Zo zie je meteen wat eerst kwam, wat overlapt en wat nog loopt.

    Een jaartal is precies genoeg, dus hij is ook geschikt voor geschiedenis.
about-timeline-uses =
    Laat het einde leeg voor wat nog loopt: de balk gaat door tot vandaag.
    Groepeer de balken, bijvoorbeeld per restaurant, om één ding door de tijd te volgen.
    Kies waar een balk naar linkt, om de pagina van het ding te openen.

about-map-short = Waar dingen zijn
about-map-intro =
    Een kaart toont waar dingen zijn. Een plaats kan een punt, een lijn of een vlak zijn, geschreven als WKT of GeoJSON, de twee gangbare notaties voor coördinaten.

    De coördinaten moeten in lengte- en breedtegraden zijn (WGS 84). De kaart rekent nationale stelsels, zoals Rijksdriehoekscoördinaten, niet om.
about-map-uses =
    Zeg in een pop-up wat een plaats is, met een naam, een beschrijving en een afbeelding.
    Houd soorten plaatsen uit elkaar, met een kleur of een icoon in de markering.
    Geef plaatsen een type: punten van één type die dicht bij elkaar liggen worden één markering met hun aantal.
    Kies waar een plaats naar linkt, om de pagina van het ding te openen.

about-gallery-short = Dingen als kaarten met een afbeelding
about-gallery-intro =
    Een galerij toont dingen als kaarten, elk met een afbeelding, een naam en een korte tekst. Ze is om rond te kijken, niet om te vergelijken: iets herkennen wat je kent, of iets vinden wat je aanspreekt.
about-gallery-uses =
    Gebruik een query die elk ding één keer geeft, met het adres van de afbeelding.
    Voeg een type en een beschrijving toe, om te zeggen wat er op de kaart staat.
    Bepaal de volgorde met `ORDER BY` in de query.
    Kies waar een kaart naar linkt, om de pagina van het ding te openen.

about-network-short = Dingen met de lijnen ertussen
about-network-intro =
    Een netwerk toont dingen met lijnen ertussen: wie van wie leerde, of welk gerecht welk ingrediënt heeft. Het laat zien wat een tabel verbergt, zoals een ding waar alles mee verbonden is, of een groep die op zichzelf staat.

    Een te groot netwerk wordt een kluwen, dus er kunnen hoogstens 150 dingen en 300 lijnen zijn.
about-network-uses =
    Laat elke rij van de query een lijn zijn: van het ene ding naar het andere.
    Zeg bij de lijn wat het verband is, als er meer dan één soort is.
    Beperk de query tot een deel, zoals één keuken, om het leesbaar te houden.
    Zoom in, verschuif het, en bewaar het als SVG.

about-table-short = Rijen en kolommen, om precieze waarden op te zoeken
about-table-intro =
    Een tabel toont de rijen van query's in kolommen die je kiest. Het is de beste keuze als mensen precieze waarden willen opzoeken, of als er veel over elk ding te zeggen is.

    Het verschil met het resultaat op de pagina van een [query](query): je kiest de kolommen, hun volgorde en hun koppen.
about-table-uses =
    Kies welke kolommen je toont, sleep ze op volgorde, en geef ze een eigen kop.
    Zet meerdere query's in één tabel: hun rijen komen onder elkaar, in dezelfde kolommen.
    Voeg de rijen van verschillende query's over hetzelfde ding samen tot één, door van elke query de kolom te kiezen die zegt welk ding het is.
    Sorteer door op een kop te klikken.
    Alleen SELECT-query's passen in een tabel, CONSTRUCT-query's niet.
