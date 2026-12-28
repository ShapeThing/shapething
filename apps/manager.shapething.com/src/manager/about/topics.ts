import type { NamedNode } from "@rdfjs/types";
import { owl, rdf, rdfs, sh } from "@shapething/shacl-renderer";
import { dcatDataset, visualisationGraph } from "../data-model/graphRoles.ts";
import { st } from "../hierarchy/roles.ts";

// The standards the semantic web is made of, each on the ones after it.
export const layers = ["shacl", "sparql", "owl", "rdfs", "rdf", "iri"] as const;
export type Layer = (typeof layers)[number];

export type TopicGroup = "knowledge" | "shapes" | "data" | "visualisations";
export const topicGroups: TopicGroup[] = ["knowledge", "shapes", "data", "visualisations"];

// What explains a class the manager knows by itself, or the standard a group of them is from. Its texts are the messages about-<id>-short
// (a few words, for the list), about-<id>-intro and about-<id>-uses, a use on each line
// (l10n/ftl/about.*.ftl).
export type Topic = {
  id: string;
  group: TopicGroup;
  // The classes it is about, none for a standard.
  types: NamedNode[];
  // The class it has the mark of, when that is not the first one it is about.
  mark?: NamedNode;
  // The message id of its title: about-<id>, unless the class already has a word.
  title?: string;
  // Where it is among the standards, and whose history it tells: about-history-<history>.
  layer?: Layer;
  history?: "rdf" | "owl" | "shacl" | "sparql" | "dcat";
  // An example, in Turtle.
  example?: string;
  // Where it is defined, by the name of the document.
  specs?: [name: string, href: string][];
  // Other topics, by id.
  related: string[];
};

const OWL_SPEC = "https://www.w3.org/TR/owl2-syntax/";
const OWL_PRIMER: [string, string] = [
  "OWL 2 Web Ontology Language Primer",
  "https://www.w3.org/TR/owl2-primer/",
];
const RDFS_SPEC = "https://www.w3.org/TR/rdf-schema/";
const SHACL_SPEC = "https://www.w3.org/TR/shacl/";

const visualisation = (id: string, name: string, ...related: string[]): Topic => ({
  id,
  group: "visualisations",
  types: [st(name)],
  title: `kind-${id}`,
  related: [...related, "query"],
});

export const topics: Topic[] = [
  {
    id: "owl",
    group: "knowledge",
    types: [],
    mark: owl("Ontology"),
    layer: "owl",
    history: "owl",
    example: `ex:Dish a owl:Class .

ex:Soup
    a owl:Class ;
    rdfs:subClassOf ex:Dish .

ex:hasIngredient
    a owl:ObjectProperty ;
    rdfs:domain ex:Dish ;
    rdfs:range ex:Ingredient .`,
    specs: [
      ["OWL 2 Web Ontology Language Overview", "https://www.w3.org/TR/owl2-overview/"],
      OWL_PRIMER,
    ],
    related: ["shacl", "ontology", "class", "object-property", "restriction"],
  },
  {
    id: "ontology",
    group: "knowledge",
    types: [owl("Ontology")],
    layer: "owl",
    history: "owl",
    example: `<http://example.org/kitchen>
    a owl:Ontology ;
    rdfs:label "Kitchen"@en ;
    owl:imports <http://example.org/units> .`,
    specs: [["OWL 2: Ontologies", `${OWL_SPEC}#Ontologies`], OWL_PRIMER],
    related: ["class", "shapes-graph", "data-graph"],
  },
  {
    id: "class",
    group: "knowledge",
    types: [owl("Class")],
    layer: "owl",
    history: "owl",
    example: `ex:Soup
    a owl:Class ;
    rdfs:subClassOf ex:Dish ;
    rdfs:label "Soup"@en .`,
    specs: [["OWL 2: Classes", `${OWL_SPEC}#Classes`], OWL_PRIMER],
    related: ["rdfs-class", "restriction", "object-property", "individual", "node-shape"],
  },
  {
    id: "rdfs-class",
    group: "knowledge",
    types: [rdfs("Class")],
    layer: "rdfs",
    history: "rdf",
    example: `ex:Dish
    a rdfs:Class ;
    rdfs:label "Dish"@en .`,
    specs: [["RDF Schema: Classes", `${RDFS_SPEC}#ch_classes`]],
    related: ["class", "rdf-property", "node-shape"],
  },
  {
    id: "rdf-property",
    group: "knowledge",
    types: [rdf("Property")],
    layer: "rdfs",
    history: "rdf",
    example: `ex:servings
    a rdf:Property ;
    rdfs:domain ex:Dish ;
    rdfs:range xsd:integer .`,
    specs: [["RDF Schema: Properties", `${RDFS_SPEC}#ch_properties`]],
    related: ["object-property", "datatype-property", "property-shape"],
  },
  {
    id: "object-property",
    group: "knowledge",
    types: [owl("ObjectProperty")],
    layer: "owl",
    history: "owl",
    example: `ex:hasIngredient
    a owl:ObjectProperty ;
    rdfs:domain ex:Dish ;
    rdfs:range ex:Ingredient ;
    owl:inverseOf ex:isIngredientOf .`,
    specs: [["OWL 2: Object Properties", `${OWL_SPEC}#Object_Properties`], OWL_PRIMER],
    related: ["datatype-property", "property-characteristics", "property-shape", "class"],
  },
  {
    id: "datatype-property",
    group: "knowledge",
    types: [owl("DatatypeProperty")],
    layer: "owl",
    history: "owl",
    example: `ex:cookingTime
    a owl:DatatypeProperty ;
    rdfs:domain ex:Dish ;
    rdfs:range xsd:duration .`,
    specs: [["OWL 2: Data Properties", `${OWL_SPEC}#Data_Properties`], OWL_PRIMER],
    related: ["object-property", "annotation-property", "property-shape"],
  },
  {
    id: "annotation-property",
    group: "knowledge",
    types: [owl("AnnotationProperty"), owl("OntologyProperty")],
    layer: "owl",
    history: "owl",
    example: `ex:editorialNote
    a owl:AnnotationProperty ;
    rdfs:label "Editorial note"@en .

ex:Soup ex:editorialNote "Ask a chef whether stew belongs here."@en .`,
    specs: [["OWL 2: Annotation Properties", `${OWL_SPEC}#Annotation_Properties`]],
    related: ["object-property", "datatype-property", "ontology"],
  },
  {
    id: "property-characteristics",
    group: "knowledge",
    types: [
      "FunctionalProperty",
      "InverseFunctionalProperty",
      "TransitiveProperty",
      "SymmetricProperty",
      "AsymmetricProperty",
      "ReflexiveProperty",
      "IrreflexiveProperty",
    ].map((name) => owl(name)),
    layer: "owl",
    history: "owl",
    example: `ex:partOf
    a owl:ObjectProperty , owl:TransitiveProperty .

ex:clove ex:partOf ex:garlicBulb .
ex:garlicBulb ex:partOf ex:garlicPlant .`,
    specs: [["OWL 2: Object Property Axioms", `${OWL_SPEC}#Object_Property_Axioms`], OWL_PRIMER],
    related: ["object-property", "datatype-property", "property-shape"],
  },
  {
    id: "restriction",
    group: "knowledge",
    types: [owl("Restriction")],
    layer: "owl",
    history: "owl",
    example: `ex:VegetarianDish
    a owl:Class ;
    rdfs:subClassOf [
        a owl:Restriction ;
        owl:onProperty ex:hasIngredient ;
        owl:allValuesFrom ex:VegetarianIngredient
    ] .`,
    specs: [
      ["OWL 2: Object Property Restrictions", `${OWL_SPEC}#Object_Property_Restrictions`],
      OWL_PRIMER,
    ],
    related: ["class", "property-shape"],
  },
  {
    id: "individual",
    group: "knowledge",
    types: [owl("NamedIndividual")],
    layer: "owl",
    history: "owl",
    example: `ex:Vegan
    a owl:NamedIndividual , ex:Diet ;
    rdfs:label "Vegan"@en .`,
    specs: [["OWL 2: Individuals", `${OWL_SPEC}#Individuals`], OWL_PRIMER],
    related: ["class", "data-graph"],
  },
  {
    id: "shacl",
    group: "shapes",
    types: [],
    mark: sh("ShapesGraph"),
    layer: "shacl",
    history: "shacl",
    example: `ex:DishShape
    a sh:NodeShape ;
    sh:targetClass ex:Dish ;
    sh:property [
        a sh:PropertyShape ;
        sh:path ex:hasIngredient ;
        sh:class ex:Ingredient ;
        sh:minCount 1 ;
        sh:message "A dish needs an ingredient."@en
    ] .`,
    specs: [
      ["Shapes Constraint Language (SHACL)", SHACL_SPEC],
      ["SHACL Advanced Features", "https://www.w3.org/TR/shacl-af/"],
    ],
    related: ["owl", "shapes-graph", "node-shape", "property-shape", "rule"],
  },
  {
    id: "shapes-graph",
    group: "shapes",
    types: [sh("ShapesGraph")],
    layer: "shacl",
    history: "shacl",
    example: `<http://example.org/kitchen-shapes>
    a sh:ShapesGraph ;
    sh:dataGraph <http://example.org/recipes> .`,
    specs: [["SHACL: Shapes Graph", `${SHACL_SPEC}#shapes-graph`]],
    related: ["node-shape", "data-graph", "ontology"],
  },
  {
    id: "node-shape",
    group: "shapes",
    types: [sh("NodeShape"), sh("Shape")],
    layer: "shacl",
    history: "shacl",
    example: `ex:DishShape
    a sh:NodeShape ;
    sh:targetClass ex:Dish ;
    sh:property ex:DishShape-name , ex:DishShape-ingredient .`,
    specs: [["SHACL: Node Shapes", `${SHACL_SPEC}#node-shapes`]],
    related: ["property-shape", "property-group", "class", "sparql-constraint", "rule"],
  },
  {
    id: "property-shape",
    group: "shapes",
    types: [sh("PropertyShape")],
    layer: "shacl",
    history: "shacl",
    example: `ex:DishShape-ingredient
    a sh:PropertyShape ;
    sh:path ex:hasIngredient ;
    sh:name "Ingredient"@en ;
    sh:class ex:Ingredient ;
    sh:minCount 1 .`,
    specs: [
      ["SHACL: Property Shapes", `${SHACL_SPEC}#property-shapes`],
      ["SHACL: Core Constraint Components", `${SHACL_SPEC}#core-components`],
    ],
    related: ["node-shape", "property-group", "object-property", "datatype-property"],
  },
  {
    id: "property-group",
    group: "shapes",
    types: [sh("PropertyGroup")],
    layer: "shacl",
    history: "shacl",
    example: `ex:Preparation
    a sh:PropertyGroup ;
    rdfs:label "Preparation"@en ;
    sh:order 2 .

ex:DishShape-cookingTime sh:group ex:Preparation .`,
    specs: [["SHACL: sh:group", `${SHACL_SPEC}#group`]],
    related: ["property-shape", "node-shape"],
  },
  {
    id: "sparql-constraint",
    group: "shapes",
    types: [sh("SPARQLConstraint")],
    layer: "shacl",
    history: "shacl",
    example: `ex:DishShape sh:sparql [
    a sh:SPARQLConstraint ;
    sh:message "The cooking time is longer than the total time."@en ;
    sh:select """SELECT $this ?value WHERE {
        $this ex:cookingMinutes ?value ; ex:totalMinutes ?total .
        FILTER (?value > ?total)
    }"""
] .`,
    specs: [["SHACL: SPARQL-based Constraints", `${SHACL_SPEC}#sparql-constraints`]],
    related: ["node-shape", "property-shape", "rule", "query"],
  },
  {
    id: "rule",
    group: "shapes",
    types: [sh("SPARQLRule"), sh("TripleRule"), sh("Rule")],
    title: "kind-rule",
    layer: "shacl",
    history: "shacl",
    example: `ex:DishShape sh:rule [
    a sh:SPARQLRule ;
    sh:construct """CONSTRUCT { $this a ex:QuickDish } WHERE {
        $this ex:totalMinutes ?total .
        FILTER (?total <= 20)
    }"""
] .`,
    specs: [["SHACL Advanced Features: Rules", "https://www.w3.org/TR/shacl-af/#rules"]],
    related: ["node-shape", "sparql-constraint", "query"],
  },
  {
    id: "data-graph",
    group: "data",
    types: [sh("DataGraph")],
    layer: "rdf",
    history: "rdf",
    example: `<http://example.org/recipes>
    a sh:DataGraph ;
    sh:shapesGraph <http://example.org/kitchen-shapes> .

ex:tomatoSoup
    a ex:Soup ;
    rdfs:label "Tomato soup"@en .`,
    specs: [
      ["SHACL: Data Graph", `${SHACL_SPEC}#data-graph`],
      ["RDF 1.1 Primer", "https://www.w3.org/TR/rdf11-primer/"],
    ],
    related: ["shapes-graph", "ontology", "individual", "visualisation-graph"],
  },
  {
    id: "dataset",
    group: "data",
    types: [dcatDataset],
    layer: "rdf",
    history: "dcat",
    example: `<http://example.org/>
    a dcat:Dataset ;
    dcterms:title "Kitchen"@en ;
    dcterms:publisher <http://example.org/publisher> .`,
    specs: [
      ["Data Catalog Vocabulary (DCAT)", "https://www.w3.org/TR/vocab-dcat-3/#Class:Dataset"],
    ],
    related: ["data-graph", "ontology", "shapes-graph"],
  },
  {
    id: "visualisation-graph",
    group: "visualisations",
    types: [visualisationGraph],
    related: ["folder", "query", "bar-chart", "table"],
  },
  { ...visualisation("folder", "Folder", "visualisation-graph") },
  {
    id: "query",
    group: "visualisations",
    types: [st("Query")],
    title: "kind-query",
    layer: "sparql",
    history: "sparql",
    example: `ex:dishes-per-cuisine
    a st:Query ;
    rdfs:label "Dishes per cuisine"@en ;
    sh:select """SELECT ?cuisine (COUNT(?dish) AS ?dishes) WHERE {
        ?dish a ex:Dish ; ex:cuisine ?cuisine .
    } GROUP BY ?cuisine""" .`,
    specs: [["SPARQL 1.1 Query Language", "https://www.w3.org/TR/sparql11-query/"]],
    related: ["table", "bar-chart", "sparql-constraint", "folder"],
  },
  visualisation("bar-chart", "BarChart", "time-series", "matrix"),
  visualisation("time-series", "TimeSeries", "bar-chart", "timeline"),
  visualisation("matrix", "Matrix", "table", "bar-chart"),
  visualisation("calendar", "Calendar", "timeline"),
  visualisation("timeline", "Timeline", "calendar", "time-series"),
  visualisation("map", "Map", "gallery"),
  visualisation("gallery", "Gallery", "table", "map"),
  visualisation("network", "Network", "matrix"),
  visualisation("table", "Table", "gallery", "matrix"),
];

const byId = new Map(topics.map((topic) => [topic.id, topic]));
const byType = new Map(topics.flatMap((topic) => topic.types.map((type) => [type.value, topic])));

export const topicById = (id: string | undefined): Topic | undefined =>
  id === undefined ? undefined : byId.get(id);
export const topicOf = (type: { value: string }): Topic | undefined => byType.get(type.value);

export const topicTitle = ({ id, title }: Topic): string => title ?? `about-${id}`;
