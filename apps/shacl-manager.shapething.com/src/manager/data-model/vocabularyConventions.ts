// What particular vocabularies say their own way, that the manager reads as the standard thing.
// Add the next one here. Plain strings, no imports: vite.config.ts loads this file too.

// schema.org, served at http and https alike.
const schema = (name: string) => [`http://schema.org/${name}`, `https://schema.org/${name}`];

// schema.org's domainIncludes and rangeIncludes: a property's domain and range when it has no
// rdfs:domain or rdfs:range, read from an import only (the data model itself says rdfs:domain).
export const domainIncludes = schema("domainIncludes");
export const rangeIncludes = schema("rangeIncludes");

// schema.org's datatypes, which the graph lists inside a box like an XSD datatype.
export const schemaDatatypes = [
  "Text",
  "Boolean",
  "Number",
  "Integer",
  "Float",
  "Date",
  "DateTime",
  "Time",
  "URL",
].flatMap(schema);

// RDA (the Open Metadata Registry): a term with this status, of this value, is deprecated, as
// with owl:deprecated true.
export const regapStatus = "http://metadataregistry.org/uri/profile/regap/status";
export const regStatusDeprecated = "http://metadataregistry.org/uri/RegStatus/1008";

// What `$__name` stands for in a .rq file (vite.config.ts replaces it on import; an unknown name
// fails the build). A predicate placeholder becomes an alternative path, so the file is valid SPARQL
// before and after.
const alternatives = (iris: string[]) => `(${iris.map((iri) => `<${iri}>`).join("|")})`;
export const sparqlConstants: Record<string, string> = {
  domainIncludes: alternatives(domainIncludes),
  rangeIncludes: alternatives(rangeIncludes),
};
