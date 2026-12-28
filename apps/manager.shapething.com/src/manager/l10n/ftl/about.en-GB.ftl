
## What explains the classes the manager knows (about/topics.ts). In -intro and about-history-*
## an empty line starts a paragraph; in -uses each line is an item. `code`, [a link](to another topic).

about-title = The building blocks
about-all =
    .aria-label = All building blocks
about-all-open = All building blocks
about-overview = Overview
about-intro =
    Everything in the manager is made of a small number of building blocks. An ontology says which kinds of things there are, shapes say what the data about them has to look like, the data describes the things themselves, and queries and visualisations show what is in it.

    Pick one to read what it is and what you can do with it. You also get there by clicking the type before the title of a page.
about-group-knowledge = Knowledge: OWL and RDF Schema
about-group-knowledge-intro = What the words mean. An [ontology](ontology) names the kinds of things in your field, as [classes](class), and the properties that describe and connect them. Start here to agree on terms, or import an ontology that already has them.
about-group-shapes = Shapes: SHACL
about-group-shapes-intro = What the data has to look like. A [node shape](node-shape) says which fields a thing has, and which values each may hold. The manager uses shapes to check data, and to make the forms you edit it with.
about-group-data = Data
about-group-data-intro = The things themselves: this recipe, that chef. A [data graph](data-graph) holds what is known about them, in the words of an ontology and in the form the shapes ask for. The graphs of a project together are a [dataset](dataset), with a description of who made it and how it may be used.
about-group-visualisations = Queries and visualisations
about-group-visualisations-intro = What is in the data. A [query](query) asks a question of your graphs, and a visualisation shows the answer, for example as a table, a chart or a map. They are saved in a graph of their own, and show the data as it is now.
about-uses = What you can do with it
about-example = Example
about-history = A little history
about-stack = Where it is in the stack
about-stack-all = The stack of standards
about-related = Related
about-specs = The standard
about-columns = What it needs from a query
about-column = Column
about-column-for = What it is for
about-column-values = Values
about-column-optional = optional
about-kind-text = text
about-kind-number = a number
about-kind-date = a date or a year
about-kind-day = a date with a day
about-kind-geo = a place (WKT or GeoJSON)
about-kind-color = a colour
about-kind-icon = the name of an icon
about-kind-image = the address of a picture
about-kind-thing = a thing (an IRI)

about-stack-intro = The semantic web is a stack of open standards of the W3C. You don't need all of them at once: each adds something to the ones below it.
about-layer-iri = Gives every thing a name that is unique in the world, and looks like a web address.
about-layer-rdf = Says things in statements of three parts, subject, predicate and object, which together form a graph.
about-layer-rdfs = Adds classes and properties, and hierarchies of both.
about-layer-owl = Adds logic: what follows from what, and what can't both be true.
about-layer-sparql = Asks questions of a graph, and makes new graphs from the answers.
about-layer-shacl = Checks whether a graph has the form you expect, and describes the forms to edit it with.

about-history-rdf =
    In 1998 Tim Berners-Lee, who invented the web, described a plan for a web of data that computers can read too: the semantic web. RDF, the Resource Description Framework, became its foundation. The first version was a W3C standard in 1999.

    RDF Schema followed, to say which classes and properties there are. Both were standardised together in 2004. RDF 1.1 of 2014 made Turtle, the notation of the examples here, an official one.
about-history-owl =
    OWL, the Web Ontology Language, grew out of two research projects from around 2000: DAML in the United States and OIL in Europe. They were joined into DAML+OIL, and that became OWL, a W3C standard since 2004. OWL 2, the version in use now, is from 2009.

    Its foundation is description logic, a branch of logic for reasoning about categories. That is why OWL works with an open world: what is not stated is unknown, not false. OWL draws conclusions from data, but it does not reject data that is incomplete. For that there is SHACL.
about-history-shacl =
    For a long time the semantic web had good ways to give data meaning, but no standard to check it. Everyone who exchanged data needed one, and several solutions came up, such as SPIN, Resource Shapes and ShEx.

    From 2014 a W3C working group turned those ideas into SHACL, the Shapes Constraint Language, a standard since 2017. Unlike OWL it looks at the data as it is: a value that is required and missing is an error. Shapes also turned out to be a good description of a form, and that is how the manager uses them.
about-history-sparql =
    SPARQL is the query language of RDF, and a W3C standard since 2008. Its name is a joke in itself: SPARQL Protocol and RDF Query Language. It looks like SQL, but instead of joining tables you draw a pattern, and the query finds every place in the graph where it fits.

    SPARQL 1.1 of 2013 added counting and other aggregates, subqueries, changing data, and asking several databases at once.
about-history-dcat =
    DCAT, the Data Catalog Vocabulary, was made to let governments describe their open data in the same way, so one catalogue can take over the datasets of another. It is a W3C standard since 2014, with a third version from 2024.

    Many countries have a profile of it: the same vocabulary with agreements on what is required. DCAT-AP is the European one, and DCAT-AP-NL the Dutch.

## Knowledge

about-owl = OWL
about-owl-short = The language to say what words mean
about-owl-intro =
    OWL, the Web Ontology Language, is a language to describe what the words in your data mean. You write an [ontology](ontology) in it: the kinds of things there are, as [classes](class), and the properties that connect them, such as an [object property](object-property) or a [datatype property](datatype-property).

    What you write down has a precise meaning, so a program can draw conclusions from it. If every soup is a dish, and this is a soup, then it is a dish, also when nobody said so. A program that does this is called a reasoner.

    OWL does not check whether data is complete. A dish without an ingredient is not wrong to OWL: the ingredient is just not known yet. To ask for one you use [SHACL](shacl). The two go well together: OWL says what a dish is, SHACL what you want to know about each dish.
about-owl-uses =
    Agree on the words of your field, in a form both people and computers can read.
    Build on ontologies others have made, and connect your data to theirs.
    Put classes and properties in a hierarchy, from general to precise.
    Say what can't both be true, such as a dish that is also a person, so a reasoner finds contradictions.
    Describe a class by its properties, with a [restriction](restriction).
    Start your shapes from it: Create shape on the page of a class makes a [node shape](node-shape) of what the ontology says.

about-ontology = Ontology
about-ontology-short = The words of a field of knowledge, and what they mean
about-ontology-intro =
    An ontology describes a field of knowledge: which kinds of things there are, how they relate, and what each word means. It is an agreement that people can read and computers can use.

    In the manager an ontology is a graph with [classes](class) and properties. It says nothing about the form data must have; that is what a [shapes graph](shapes-graph) is for.
about-ontology-uses =
    Build a hierarchy of classes, and give each its properties.
    Import another ontology with `owl:imports`, and build on its terms instead of inventing them again.
    Give it a name, a description and a version, so others know what they are using.
    Declare prefixes, which make the IRIs in the graph short and readable.

about-class = Class
about-class-short = A kind of thing, such as a dish or a person
about-class-intro =
    A class is a kind of thing, such as a dish, a person or a building. The things of that kind are its instances.

    A class says what something is, not which fields it has to have. In OWL a class is a set: a subclass is a smaller set in it, so every soup is also a dish.
about-class-uses =
    Put it below another class with `rdfs:subClassOf`. Everything that holds for the class above holds for it too.
    Give it properties, on its Properties tab. It inherits those of the classes above it.
    Say how it relates to other classes: the same as one, never together with one, or a combination of several.
    Describe it more precisely with [restrictions](restriction).
    Make a [node shape](node-shape) for it with Create shape. What the ontology says about its properties becomes the first constraints.

about-rdfs-class = Class (RDF Schema)
about-rdfs-class-short = The older and simpler kind of class
about-rdfs-class-intro =
    A class of RDF Schema is a kind of thing, just as an [OWL class](class). RDF Schema is the older and simpler of the two: it has classes, subclasses and properties, but no logic to combine them with.

    Many well-known vocabularies only use RDF Schema, because it is all they need. Every OWL class is also an RDF Schema class, so you can use both together.
about-rdfs-class-uses =
    Put it below another class with `rdfs:subClassOf`.
    Give it properties, on its Properties tab.
    Make a [node shape](node-shape) for it, exactly as for an OWL class.
    Turn it into an OWL class by changing its type, when you want to say more about it.

about-rdf-property = Property (RDF)
about-rdf-property-short = Connects a thing with a value of any kind
about-rdf-property-intro =
    A property connects a thing with a value: a dish with its cook, or a dish with the number of servings. It is the middle part of every statement in RDF.

    `rdf:Property` is the most general kind. It does not say whether the value is another thing or a text or number. A new property in the manager starts as one, and OWL has more precise kinds.
about-rdf-property-uses =
    Say with `rdfs:domain` which class it is of, and with `rdfs:range` what its values are.
    Put it below another property with `rdfs:subPropertyOf`.
    Change its type to an [object property](object-property) or a [datatype property](datatype-property) to be more precise.
    Use it in a [property shape](property-shape) to ask for it in data.

about-object-property = Object property
about-object-property-short = Connects a thing with another thing
about-object-property-intro =
    An object property connects a thing with another thing, such as a dish with an ingredient. Because the value has an IRI of its own, you can follow it and find out more: this is what makes data a graph.

    Is the value a text, a number or a date? Then it is a [datatype property](datatype-property).
about-object-property-uses =
    Say with `rdfs:domain` and `rdfs:range` which classes it connects.
    Name its opposite with `owl:inverseOf`, such as has ingredient and is ingredient of.
    Give it [characteristics](property-characteristics), such as transitive or symmetric.
    Put it below a more general property with `rdfs:subPropertyOf`.
    Use it in a [property shape](property-shape), where the form offers the things of its class to choose from.

about-datatype-property = Datatype property
about-datatype-property-short = Gives a thing a text, a number or a date
about-datatype-property-intro =
    A datatype property gives a thing a literal value: a text, a number, a date, or yes or no. The value ends there: unlike the value of an [object property](object-property) it has nothing more to say about itself.

    What kind of value it is, is said with a datatype, mostly one from XML Schema such as `xsd:integer` or `xsd:date`.
about-datatype-property-uses =
    Say with `rdfs:domain` which class it is of, and with `rdfs:range` which datatype its values have.
    Make it functional, so each thing has at most one value for it.
    Use it in a [property shape](property-shape), where its datatype decides which field the form shows, such as a date picker.

about-annotation-property = Annotation property
about-annotation-property-short = A label, a comment or a note for people
about-annotation-property-intro =
    An annotation property is for remarks: a label, a comment, an editorial note. It is meant for people, and reasoning ignores it, so you can write down anything without changing what the ontology means.

    `rdfs:label` and `rdfs:comment` are the best-known ones. An ontology property (`owl:OntologyProperty`) is related: it says something about an ontology as a whole, such as `owl:imports`.
about-annotation-property-uses =
    Add notes to classes, properties and the ontology itself, in more than one language.
    Record where a definition comes from, or who decided on it.
    Make a property for remarks of your own by giving it this type.

about-property-characteristics = Characteristics of properties
about-property-characteristics-short = How a property behaves, such as working both ways
about-property-characteristics-intro =
    OWL can say how a property behaves. A program that reasons with OWL uses that to find statements nobody wrote down, or to notice a contradiction.

    A characteristic is an extra type, beside [object property](object-property) or [datatype property](datatype-property). A property can have several.
about-property-characteristics-uses =
    Functional: a thing has at most one value, such as a date of birth. Create shape makes `sh:maxCount 1` of it.
    Inverse functional: a value belongs to at most one thing, such as a passport.
    Transitive: it passes on. What is part of a part is also part of the whole.
    Symmetric: it works both ways, such as goes well with.
    Asymmetric: it never works both ways, such as is a parent of.
    Reflexive: every thing has it with itself.
    Irreflexive: nothing has it with itself.

about-restriction = Restriction
about-restriction-short = A class described by its properties, not by a name
about-restriction-intro =
    A restriction is a class described by its properties instead of by a name: everything that has at least one ingredient, or everything of which all ingredients are vegetarian.

    It usually has no name, and is used to describe a class that has one. It is an odd name for what it does: OWL does not reject data with it, but draws conclusions from it. To check data, use a [property shape](property-shape).
about-restriction-uses =
    Some (`owl:someValuesFrom`): at least one value is of this class.
    Only (`owl:allValuesFrom`): all values are of this class.
    Value (`owl:hasValue`): one of the values is exactly this one.
    Count: at least, at most or exactly a number of values.
    Put a class below it with `rdfs:subClassOf`, or say they are the same with `owl:equivalentClass`.
    Create shape translates the restrictions on a class to constraints of its shape.

about-individual = Named individual
about-individual-short = One particular thing, with an IRI of its own
about-individual-intro =
    An individual is one particular thing, where a [class](class) is a kind of thing. A named individual is one with an IRI of its own.

    In an ontology individuals are mostly fixed values that belong to the agreement itself, such as the diets a dish can suit. Things there are many of, such as the dishes, are better kept in a [data graph](data-graph).
about-individual-uses =
    Make one on the Individuals tab of its class.
    Offer a fixed list of values to choose from, the same for everyone who uses the ontology.
    Say that two IRIs are the same thing with `owl:sameAs`, or that they are not with `owl:differentFrom`.

## Shapes

about-shacl = SHACL
about-shacl-short = The language to say what data has to look like
about-shacl-intro =
    SHACL, the Shapes Constraint Language, is a language to describe what data has to look like. You write shapes in it: a [node shape](node-shape) says which things it is about, and its [property shapes](property-shape) say which values those have, how many, and of what kind.

    A validator puts data next to the shapes and makes a report: what is wrong, where, and why. The shapes are RDF themselves, so you keep, share and query them just as the data.

    SHACL is often confused with [OWL](owl), but does something else. OWL says what words mean and draws conclusions, SHACL checks the data that is there. If a dish must have an ingredient and has none, that is an error in SHACL. You can use SHACL without an ontology, but they are stronger together.
about-shacl-uses =
    Check data before you publish it, or when you get it from someone else.
    Make forms: the manager builds the form of a thing from its shapes, with a field for each property.
    Agree with others on the data you exchange, in a [shapes graph](shapes-graph) that both sides can check with.
    Make a profile of a standard: the same words, with stricter rules.
    Check what goes further than one field with a [SPARQL constraint](sparql-constraint).
    Add what follows from the data with [rules](rule).

about-shapes-graph = Shapes graph
about-shapes-graph-short = The rules the data has to follow, together
about-shapes-graph-intro =
    A shapes graph holds the rules for data: which fields a thing has, which are required, and what goes in them. The rules are [node shapes](node-shape) with [property shapes](property-shape).

    An [ontology](ontology) says what words mean, a shapes graph what you expect of the data in one situation. So the same ontology can have several shapes graphs: a strict one for publishing, and a loose one for entering data.
about-shapes-graph-uses =
    Link it to the data it is for, with `sh:dataGraph` here or `sh:shapesGraph` in the [data graph](data-graph). The manager then shows and edits that data with these shapes.
    Import another shapes graph, and only add or disable what differs. That is how you make a profile of a standard.
    Use one graph as ontology and shapes graph at once, for a small model.
    Exchange it: any SHACL validator can check data with it.

about-node-shape = Node shape
about-node-shape-short = What the data about one thing looks like
about-node-shape-intro =
    A node shape describes what the data about one thing has to look like. It says which things it is about, its target, and which properties those have.

    In the manager a node shape is also the form: every [property shape](property-shape) in it is a field.
about-node-shape-uses =
    Point it at a class with `sh:targetClass`, or at certain things, or at everything that has a property.
    Add fields to it on its Properties tab, and drag them in the order the form shows.
    Combine shapes: this shape and that one, one of several, or not that one.
    Close it with `sh:closed`, so a property that is not in it is an error.
    See the form it makes with Preview, with generated example data.
    Specialise an imported shape: you get a copy to change, and the original is disabled.
    Add [queries](sparql-constraint) and [rules](rule) for what can't be said with fields.

about-property-shape = Property shape
about-property-shape-short = One field: how many values, and which
about-property-shape-intro =
    A property shape is about one property of a thing: which one, how many values it may have, and what these have to be. It belongs to a [node shape](node-shape).

    In a form it is a field. Its name is the label, its description the help text, and its constraints decide which editor you get and which errors.
about-property-shape-uses =
    Pick the property with `sh:path`. A path can also go further, to a value of a value, or back.
    Make it required with `sh:minCount 1`, or allow one value with `sh:maxCount 1`.
    Say what values are allowed: a datatype, things of a class, a list to choose from, a pattern, or a smallest and largest value.
    Pick how it is shown and edited, with a viewer and an editor.
    Give it a role, such as the label or the picture of a thing. The rest of the manager uses that too, in lists, search and visualisations.
    Put it under a heading with a [property group](property-group).
    Write the message people get when a value is not right.

about-property-group = Property group
about-property-group-short = A heading in a form, with its fields
about-property-group-intro =
    A property group is a heading in a form with the fields that belong together below it. It only changes how a form looks: it says nothing about the data, and a validator ignores it.
about-property-group-uses =
    Drag properties to it on the Properties tab of a [node shape](node-shape).
    Put the groups in order, so the most important fields come first.
    Put a group in another one, to make a long form easier to read.
    Use the same group in several shapes: their fields come together when one form has both.

about-sparql-constraint = SPARQL constraint
about-sparql-constraint-short = A check that takes a query
about-sparql-constraint-intro =
    Most of what you want to check can be said with a [property shape](property-shape). A SPARQL constraint is for the rest: a comparison between several properties, or a condition on how things are connected.

    It is a query that looks for what is wrong. Every row it finds is an error, and `$this` in it is the thing being checked.
about-sparql-constraint-uses =
    Compare values, such as an end that comes before the start.
    Check something about several things together, such as a code that is used twice.
    Write a message with `sh:message` that says what is wrong and how to solve it.
    Make it a warning instead of an error with `sh:severity`.

about-rule-short = Adds what follows from the data
about-rule-intro =
    A rule adds statements to the data that follow from what is there. Where a constraint says what is wrong, a rule says what else is true.

    There are two kinds. A triple rule (`sh:TripleRule`) makes one statement, from a subject, a predicate and an object. A SPARQL rule (`sh:SPARQLRule`) makes them with a CONSTRUCT query. Rules are in an extension of SHACL, so not every SHACL tool runs them.
about-rule-uses =
    Derive a class or a value, so nobody has to enter it: a dish that is ready in twenty minutes is a quick dish.
    Only run it for things that meet a condition, with `sh:condition`.
    Run rules in a certain order with `sh:order`, when one builds on another.
    Switch one off with `sh:deactivated` without deleting it.

## Data

about-data-graph = Data graph
about-data-graph-short = The things themselves: dishes, restaurants, people
about-data-graph-intro =
    A data graph holds the things themselves: the dishes, the restaurants, the people. An [ontology](ontology) gives their classes and properties a meaning, and a [shapes graph](shapes-graph) says what they have to look like.

    You could start with only data. The manager gets a lot more useful with shapes, as it makes its forms, lists and filters from them.
about-data-graph-uses =
    Link it to its shapes with `sh:shapesGraph`. Its things then get readable pages, and forms to edit them.
    Go through it as a tree or a graph, and narrow it down with filters.
    Refer to things in another graph: an IRI means the same everywhere.
    Ask questions of it with a [query](query), and show the answers in a visualisation.

about-dataset = Dataset
about-dataset-short = A collection of data, and who made it
about-dataset-intro =
    A dataset is a collection of data that is published or managed as one. Its description says what is in it, who made it, and what you may do with it.

    In the manager the graphs of a project together are a dataset. What describes it is a graph of its own, the metadata, and the page of the dataset shows it at the top.
about-dataset-uses =
    Give the dataset a title and a description. The title is then its name in the manager.
    Say who publishes it, so others know who to turn to.
    Use the same description for a data catalogue: DCAT is what those read.
    Describe other datasets, in a [data graph](data-graph) that is a catalogue.

## Queries and visualisations

about-visualisation-graph = Visualisations graph
about-visualisation-graph-short = Where queries and visualisations are kept
about-visualisation-graph-intro =
    A visualisations graph holds saved [queries](query) and the charts, maps and tables made of them, in [folders](folder). It has no data of its own: it shows what is in the other graphs of the dataset.

    These classes are not from a W3C standard but from ShapeThing itself. They are stored as RDF all the same, in the same dataset as the rest.
about-visualisation-graph-uses =
    Save the questions you ask of the data more often.
    Show an answer in a form that fits it, from a [table](table) to a [map](map).
    Declare the prefixes for the queries once, on the page of the graph.
    Link to a visualisation: each has an address of its own.

about-folder-short = Keeps what belongs together in one place
about-folder-intro =
    A folder keeps queries and visualisations together that belong together. A folder can be in another folder.
about-folder-uses =
    Drag queries, visualisations and folders to it in the sidebar.
    See what is in it on its page, as a table or as a grid.
    Make something new in it straight away, with New on its page.

about-query-short = A question to the data, saved under a name
about-query-intro =
    A query is a question to the data, written in SPARQL and saved under a name. Its page runs it and shows the result. It works on the graphs of the dataset as they are saved.

    There are two kinds. A SELECT query gives a table, with a column for each variable. A CONSTRUCT query gives a new graph. Every visualisation draws the result of a query.
about-query-uses =
    Write it with help: the editor completes classes, properties and values from the data.
    Use `st:label(?thing)` to get the name of a thing, in the language of the page.
    Ask it of all graphs, or only of those you name with `FROM`.
    Use the same query for several visualisations: change it once, and all of them follow.

about-bar-chart-short = Compares a number between things
about-bar-chart-intro =
    A bar chart compares a number between things: the dishes of each cuisine, or the seats of each restaurant. The longer the bar, the higher the number.

    It works best with a limited number of bars. For numbers through time a [time series](time-series) is clearer.
about-bar-chart-uses =
    Sort the bars with `ORDER BY` in the query: they are drawn in that order.
    Add a second query to compare. Bars with the same label come together, each query in its own colour.
    Leave out the small ones with `LIMIT` when there are too many bars.

about-time-series-short = How numbers change over time
about-time-series-intro =
    A time series shows how numbers change over time, as a line. That makes a rise, a fall or a pattern that comes back every year easy to see.

    The time can be a year, a month, a date, or a date with a time.
about-time-series-uses =
    Draw a line for each thing, such as each restaurant, by choosing a column for the lines.
    Compare different numbers by adding a query for each. There can be at most eight lines.
    Add up in the query, such as per month, when there are too many points to read.

about-matrix-short = A number for each pair of two things
about-matrix-intro =
    A matrix has a number for each pair of two things, such as each dish and each allergen. One of them is in the rows and the other in the columns, and the higher the number, the stronger the colour.

    It is good at showing patterns and gaps: a cell that stays empty says something too.
about-matrix-uses =
    Count in the query how often two things occur together.
    Choose the order of the rows with `ORDER BY`. The columns are ordered by name, or by time when they are dates.
    Turn rows and columns around by choosing the columns the other way. There can be at most sixty columns.

about-calendar-short = Events on their day
about-calendar-intro =
    A calendar shows events on their day, by month, by week or as an agenda. It opens on the current month, or at the next event when this month has none.

    Use it when the day matters. For periods of months or years a [timeline](timeline) gives a better overview.
about-calendar-uses =
    Show anything with a date: cooking classes, deadlines, birthdays.
    Give an end too, for what takes more than a day or has a closing time.
    Choose what an event links to, to open the page of the thing.

about-timeline-short = Periods from start to end, and what overlaps
about-timeline-intro =
    A timeline shows periods as bars from their start to their end, below each other on one axis. So you see at once what came first, what overlaps and what is still going on.

    A year is precise enough, which makes it suitable for history too.
about-timeline-uses =
    Leave the end empty for what still goes on: its bar runs until today.
    Group the bars, such as by restaurant, to follow one thing through time.
    Choose what a bar links to, to open the page of the thing.

about-map-short = Where things are
about-map-intro =
    A map shows where things are. A place can be a point, a line or an area, written as WKT or GeoJSON, the two common notations for coordinates.

    The coordinates have to be in longitude and latitude (WGS 84). The map does not convert national systems, such as the Dutch Rijksdriehoek coordinates.
about-map-uses =
    Say in a popup what a place is, with a name, a description and a picture.
    Tell kinds of places apart, by colour or by an icon in the marker.
    Give places a type: points of one type that are close together become one marker with their number.
    Choose what a place links to, to open the page of the thing.

about-gallery-short = Things as cards with a picture
about-gallery-intro =
    A gallery shows things as cards, each with a picture, a name and a short text. It is for looking around rather than comparing: recognising something you know, or finding something you like.
about-gallery-uses =
    Use a query that gives each thing once, with the address of its picture.
    Add a type and a description, to say what is on the card.
    Decide the order with `ORDER BY` in the query.
    Choose what a card links to, to open the page of the thing.

about-network-short = Things with the lines between them
about-network-intro =
    A network shows things with lines between them: who learned from whom, or which dish has which ingredient. It shows what a table hides, such as a thing everything is connected to, or a group that stands on its own.

    A network that is too large becomes a tangle, so there can be at most 150 things and 300 lines.
about-network-uses =
    Let each row of the query be a line: from one thing to another.
    Say at the line what the connection is, when there is more than one kind.
    Narrow the query down to a part, such as one cuisine, to keep it readable.
    Zoom in, move it around, and save it as SVG.

about-table-short = Rows and columns, to look up exact values
about-table-intro =
    A table shows the rows of queries in columns you choose. It is the best choice when people want to look up exact values, or when there is a lot to say about each thing.

    It differs from the result on the page of a [query](query): you choose the columns, their order and their headings.
about-table-uses =
    Choose which columns to show, drag them in order, and give them a heading of your own.
    Put several queries in one table: their rows come below each other, in the same columns.
    Merge the rows of different queries about the same thing into one, by choosing the column of each query that says which thing it is.
    Sort by clicking a heading.
    Only SELECT queries fit in a table, not CONSTRUCT queries.
