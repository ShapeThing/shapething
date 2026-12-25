// Terms of well-known vocabularies, for an editor without data to suggest from.
export const commonTerms: Record<string, string[]> = Object.fromEntries(
  Object.entries({
    "http://www.w3.org/1999/02/22-rdf-syntax-ns#":
      "type Property Statement subject predicate object first rest nil reifies",
    "http://www.w3.org/2000/01/rdf-schema#":
      "label comment Class subClassOf subPropertyOf domain range Resource",
    "http://www.w3.org/2002/07/owl#":
      "Class ObjectProperty DatatypeProperty Thing sameAs equivalentClass equivalentProperty",
    "http://www.w3.org/2001/XMLSchema#":
      "string integer decimal boolean date dateTime time float double",
    "http://www.w3.org/ns/shacl#":
      "NodeShape PropertyShape targetClass targetNode property path datatype minCount maxCount",
    "http://www.w3.org/2004/02/skos/core#":
      "Concept ConceptScheme prefLabel altLabel hiddenLabel broader narrower",
    "http://xmlns.com/foaf/0.1/": "Person name mbox homepage knows Agent",
    "http://purl.org/dc/terms/": "title description creator created modified subject",
    "https://schema.org/": "Person Organization Thing name description url",
    "http://schema.org/": "Person Organization Thing name description url",
  }).map(([namespace, terms]) => [namespace, terms.split(" ")]),
);
