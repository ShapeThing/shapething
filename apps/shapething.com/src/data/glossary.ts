// Jargon used on the site. <Term id="…"> shows the description as a tooltip and links to /documentation/glossary#id.
export type GlossaryTerm = {
  term: string;
  description: string;
  link?: { label: string; href: string };
};

export const glossary = {
  "linked-data": {
    term: "Linked data",
    description:
      "A way of publishing data where every thing has its own web address, and things link to each other, just like web pages do.",
    link: { label: "W3C: Linked Data", href: "https://www.w3.org/wiki/LinkedData" },
  },
  rdf: {
    term: "RDF",
    description:
      'The data format behind linked data. All data is written as small statements of three parts, called triples, like "this recipe – has chef – Julia Child".',
    link: { label: "RDF 1.1 Primer", href: "https://www.w3.org/TR/rdf11-primer/" },
  },
  triple: {
    term: "Triple",
    description:
      "One RDF statement, made of a subject, a predicate and an object. Compare it to one cell in a table: the row, the column and the value.",
  },
  triplestore: {
    term: "Triplestore",
    description: "A database for RDF. It stores triples and answers SPARQL queries.",
  },
  iri: {
    term: "IRI",
    description:
      "The web address that identifies a thing in RDF, like https://example.org/chef/julia-child. It works like a primary key that is unique worldwide.",
  },
  resource: {
    term: "Resource",
    description:
      "Anything that is described in RDF, such as a recipe or a chef. On this site a resource together with all its data is also called a document.",
  },
  "blank-node": {
    term: "Blank node",
    description:
      "A thing in RDF without its own web address. It only exists as part of another resource, like the ingredient lines of a recipe. Comparable to a nested object in JSON.",
  },
  sparql: {
    term: "SPARQL",
    description: "The query language for RDF, comparable to SQL for relational databases.",
    link: { label: "SPARQL 1.1 Query Language", href: "https://www.w3.org/TR/sparql11-query/" },
  },
  shacl: {
    term: "SHACL",
    description:
      "The W3C standard for describing and validating RDF data. A SHACL file contains shapes.",
    link: { label: "SHACL specification", href: "https://www.w3.org/TR/shacl/" },
  },
  shape: {
    term: "Shape",
    description:
      "A description of what a resource should look like: which properties it has, of which type and how many. Comparable to a Zod or JSON Schema. ShapeThing uses shapes to fetch, show, edit, type and generate data.",
  },
  rdfjs: {
    term: "RDF/JS",
    description:
      "Shared JavaScript interfaces for RDF data and stores. Libraries that follow them, like the ones from ShapeThing, work together.",
    link: { label: "rdf.js.org", href: "https://rdf.js.org/" },
  },
  skos: {
    term: "SKOS",
    description:
      "Simple Knowledge Organization System: the W3C vocabulary for thesauri, taxonomies and other sets of concepts in RDF.",
    link: { label: "SKOS Reference", href: "https://www.w3.org/TR/skos-reference/" },
  },
  dcat: {
    term: "DCAT",
    description:
      "Data Catalog Vocabulary: the W3C vocabulary for describing datasets and data services in a catalog.",
    link: { label: "DCAT version 3", href: "https://www.w3.org/TR/vocab-dcat-3/" },
  },
  geonovum: {
    term: "Geonovum",
    description:
      "The Dutch government organisation that develops and maintains standards for geo-information and other government data, NL-SBB and DCAT-AP-NL among them.",
    link: { label: "geonovum.nl", href: "https://www.geonovum.nl/" },
  },
  "nl-sbb": {
    term: "NL-SBB",
    description:
      "Nederlandse standaard voor het beschrijven van begrippen: the Dutch standard for describing concepts, the terms an organisation uses, what they mean and how they relate, as linked data built on SKOS. Maintained by Geonovum.",
    link: { label: "NL-SBB 1.0.1", href: "https://docs.geostandaarden.nl/nl-sbb/nl-sbb/" },
  },
  "skos-ap-nl": {
    term: "SKOS-AP-NL",
    description:
      "The SHACL profile of NL-SBB: the shapes that say what a description of concepts following NL-SBB holds. Published by Geonovum.",
    link: { label: "NL-SBB on GitHub", href: "https://github.com/Geonovum/NL-SBB" },
  },
  "dcat-ap": {
    term: "DCAT-AP",
    description:
      "The European profile of DCAT: how data portals in Europe describe their datasets and data services, with SHACL shapes to check those descriptions.",
    link: { label: "DCAT-AP", href: "https://semiceu.github.io/DCAT-AP/" },
  },
  "dcat-ap-nl": {
    term: "DCAT-AP-NL",
    description:
      "The Dutch profile on top of DCAT-AP, for exchanging descriptions of datasets and data services between data catalogs in the Netherlands. Maintained by Geonovum.",
    link: { label: "DCAT-AP-NL 3.0", href: "https://docs.geostandaarden.nl/dcat/dcat-ap-nl30/" },
  },
} satisfies Record<string, GlossaryTerm>;

export type GlossaryId = keyof typeof glossary;
