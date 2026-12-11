// The namespaces @shapething/shacl-renderer knows, for the glossary. In the docs a prefixed name in
// inline code, such as `sh:datatype`, shows its IRI and the description of its namespace on hover
// (src/markdown/rehypeGlossary.ts). The IRIs come from the renderer, the descriptions from here:
// a namespace added to the renderer without a description here fails the build.
import { prefixes } from "@shapething/shacl-renderer/internal";

type NamespaceDescription = {
  name: string;
  description: string;
  link?: { label: string; href: string };
};

const descriptions: Record<string, NamespaceDescription> = {
  rdf: {
    name: "RDF",
    description:
      "The core terms of RDF itself, such as rdf:type, which says what kind of thing a resource is.",
    link: { label: "RDF 1.1 Concepts", href: "https://www.w3.org/TR/rdf11-concepts/" },
  },
  rdfs: {
    name: "RDF Schema",
    description:
      "Basic terms to describe classes and properties, such as rdfs:label for a readable name.",
    link: { label: "RDF Schema 1.1", href: "https://www.w3.org/TR/rdf-schema/" },
  },
  owl: {
    name: "OWL",
    description:
      "The Web Ontology Language: terms to describe ontologies, such as owl:imports to include another one.",
    link: { label: "OWL 2 Overview", href: "https://www.w3.org/TR/owl2-overview/" },
  },
  xsd: {
    name: "XML Schema datatypes",
    description: "The datatypes of literal values, such as xsd:string, xsd:integer and xsd:date.",
    link: { label: "XML Schema datatypes", href: "https://www.w3.org/TR/xmlschema11-2/" },
  },
  sh: {
    name: "SHACL",
    description: "The terms to write shapes with, such as sh:path, sh:datatype and sh:minCount.",
    link: { label: "SHACL specification", href: "https://www.w3.org/TR/shacl/" },
  },
  shui: {
    name: "SHACL UI",
    description:
      "Terms that say how shapes are shown as forms and views, such as which editor or viewer a property gets.",
    link: { label: "SHACL 1.2 User Interfaces", href: "https://www.w3.org/TR/shacl12-ui/" },
  },
  dash: {
    name: "DASH",
    description:
      "An older set of SHACL extensions, including editors and viewers. Many of its ideas moved into SHACL UI.",
    link: { label: "DASH Data Shapes", href: "https://datashapes.org/dash" },
  },
  st: {
    name: "ShapeThing",
    description:
      "The terms of ShapeThing itself: its widgets and the extra settings the renderer reads from shapes.",
    link: { label: "ShapeThing ontology", href: "/documentation/ontology" },
  },
  ex: {
    name: "Example",
    description:
      "example.org, a namespace for made-up example data. It never points at anything real.",
  },
  faker: {
    name: "Faker",
    description: "Names of Faker.js generators, which the generate tool uses to make fake values.",
    link: { label: "Faker.js", href: "https://fakerjs.dev/" },
  },
  ed: {
    name: "Editor.js",
    description: "The terms the Editor.js editor uses to store its rich text documents as RDF.",
    link: { label: "Editor.js", href: "https://editorjs.io/" },
  },
  skos: {
    name: "SKOS",
    description:
      "Terms for thesauri and lists of concepts, such as skos:prefLabel and skos:broader.",
    link: { label: "SKOS Reference", href: "https://www.w3.org/TR/skos-reference/" },
  },
  skosxl: {
    name: "SKOS-XL",
    description:
      "An extension of SKOS where labels are resources of their own, so they can carry data too.",
    link: { label: "SKOS-XL", href: "https://www.w3.org/TR/skos-reference/skos-xl.html" },
  },
  foaf: {
    name: "FOAF",
    description: "Friend of a Friend: terms to describe people and how they know each other.",
    link: { label: "FOAF specification", href: "http://xmlns.com/foaf/spec/" },
  },
  dc: {
    name: "Dublin Core elements",
    description: "The original fifteen Dublin Core terms for metadata, such as title and creator.",
    link: {
      label: "DCMI Metadata Terms",
      href: "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
    },
  },
  dcterms: {
    name: "Dublin Core terms",
    description: "Metadata terms such as dcterms:title, dcterms:created and dcterms:license.",
    link: {
      label: "DCMI Metadata Terms",
      href: "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
    },
  },
  dcat: {
    name: "DCAT",
    description: "Terms to describe datasets and data catalogs.",
    link: { label: "DCAT 3", href: "https://www.w3.org/TR/vocab-dcat-3/" },
  },
  schema: {
    name: "schema.org",
    description:
      "A broad vocabulary for everyday things, such as people, places, events and recipes.",
    link: { label: "schema.org", href: "https://schema.org/" },
  },
  void: {
    name: "VoID",
    description: "Terms to describe RDF datasets: what they contain and where to query them.",
    link: { label: "VoID", href: "https://www.w3.org/TR/void/" },
  },
  prov: {
    name: "PROV-O",
    description: "Terms to describe provenance: where data came from, who made it and how.",
    link: { label: "PROV-O", href: "https://www.w3.org/TR/prov-o/" },
  },
  vann: {
    name: "VANN",
    description: "Terms to annotate vocabularies, such as their preferred prefix.",
    link: { label: "VANN", href: "https://vocab.org/vann/" },
  },
  vs: {
    name: "Vocab status",
    description: "Terms to mark how stable a term of a vocabulary is, such as testing or stable.",
    link: { label: "SW Vocab Status", href: "https://www.w3.org/2003/06/sw-vocab-status/note" },
  },
  qb: {
    name: "RDF Data Cube",
    description: "Terms for statistical data: observations with dimensions and measures.",
    link: { label: "RDF Data Cube", href: "https://www.w3.org/TR/vocab-data-cube/" },
  },
  time: {
    name: "OWL-Time",
    description: "Terms for moments and periods of time.",
    link: { label: "Time Ontology in OWL", href: "https://www.w3.org/TR/owl-time/" },
  },
  geo: {
    name: "WGS84 Geo",
    description: "Simple terms for a point on Earth: latitude, longitude and altitude.",
    link: { label: "W3C Basic Geo", href: "https://www.w3.org/2003/01/geo/" },
  },
  geosparql: {
    name: "GeoSPARQL",
    description: "Terms for geometries, such as shapes on a map written as WKT.",
    link: { label: "GeoSPARQL", href: "https://docs.ogc.org/is/22-047r1/22-047r1.html" },
  },
  geof: {
    name: "GeoSPARQL functions",
    description: "SPARQL functions on geometries, such as geof:sfIntersects.",
    link: { label: "GeoSPARQL", href: "https://docs.ogc.org/is/22-047r1/22-047r1.html" },
  },
  as: {
    name: "Activity Streams",
    description: "Terms for social activities, such as posts, likes and follows.",
    link: {
      label: "Activity Vocabulary",
      href: "https://www.w3.org/TR/activitystreams-vocabulary/",
    },
  },
  dbo: {
    name: "DBpedia ontology",
    description: "The classes and properties of DBpedia, the linked data made from Wikipedia.",
    link: { label: "DBpedia", href: "https://www.dbpedia.org/" },
  },
  dbr: {
    name: "DBpedia resources",
    description: "The things in DBpedia, one for each Wikipedia article.",
    link: { label: "DBpedia", href: "https://www.dbpedia.org/" },
  },
  dbp: {
    name: "DBpedia properties",
    description: "Properties taken as they are from Wikipedia infoboxes.",
    link: { label: "DBpedia", href: "https://www.dbpedia.org/" },
  },
};

export type Namespace = NamespaceDescription & { prefix: string; iri: string };

export const namespaces: Namespace[] = Object.entries(prefixes).map(([prefix, iri]) => {
  const description = descriptions[prefix];
  if (!description)
    throw new Error(
      `The namespace ${prefix}: (${iri}) has no description in src/data/namespaces.ts`,
    );
  return { prefix, iri, ...description };
});

const byPrefix = new Map(namespaces.map((namespace) => [namespace.prefix, namespace]));

/** The glossary id of a namespace, such as ns-sh. */
export const namespaceId = (prefix: string) => `ns-${prefix}`;

/** A prefixed name such as sh:datatype, or a bare prefix such as sh:, with its namespace and IRI. */
export function expandPrefixedName(
  text: string,
): { namespace: Namespace; iri: string } | undefined {
  const match = text.match(/^([A-Za-z][\w-]*):([\w.-]*)$/);
  const namespace = match && byPrefix.get(match[1]);
  return namespace ? { namespace, iri: namespace.iri + match[2] } : undefined;
}
