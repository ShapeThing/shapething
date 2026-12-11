// The ShapeThing ontology (http://shapething.com/) from the terms collection, in the sections of
// /documentation/ontology. The page shows it, src/pages/search-records.json.ts gives each term to the
// search as an entry of its own.
import { getCollection, type CollectionEntry } from "astro:content";

export type Term = CollectionEntry<"terms">;

export const prefixes: Record<string, string> = {
  st: "http://shapething.com/",
  rdf: "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
  rdfs: "http://www.w3.org/2000/01/rdf-schema#",
  xsd: "http://www.w3.org/2001/XMLSchema#",
  sh: "http://www.w3.org/ns/shacl#",
  shui: "http://www.w3.org/ns/shacl-ui/",
};

export const compact = (iri: string) => {
  for (const [prefix, namespace] of Object.entries(prefixes)) {
    if (iri.startsWith(namespace)) return `${prefix}:${iri.slice(namespace.length)}`;
  }
  return iri;
};

// The name of a term in the namespace: also the id of its entry on the page.
export const localName = (iri: string) => iri.slice(prefixes.st.length);

export const ontologyHref = "/documentation/ontology";

const is = (term: Term, type: string) => term.data.type.includes(type);
const isGroup = (term: Term) =>
  term.data.subClassOf?.includes(prefixes.sh + "PropertyGroup") ?? false;

// A term lands in the first section it matches.
const sections: { title: string; id: string; matches: (term: Term) => boolean }[] = [
  { title: "Editors", id: "editors", matches: (term) => is(term, prefixes.shui + "Editor") },
  { title: "Viewers", id: "viewers", matches: (term) => is(term, prefixes.shui + "Viewer") },
  { title: "Facets", id: "facets", matches: (term) => is(term, prefixes.st + "Facet") },
  { title: "Property groups", id: "property-groups", matches: isGroup },
  {
    title: "Property roles",
    id: "property-roles",
    matches: (term) => is(term, prefixes.shui + "PropertyRole"),
  },
  { title: "Classes", id: "classes", matches: (term) => is(term, prefixes.rdfs + "Class") },
  { title: "Properties", id: "properties", matches: (term) => is(term, prefixes.rdf + "Property") },
];

/** The sections of the ontology with their terms by label, without the sections that have none. */
export async function getOntology() {
  const terms = await getCollection("terms");
  const remaining = [...terms].sort((a, b) =>
    (a.data.label ?? a.id).localeCompare(b.data.label ?? b.id),
  );
  const grouped = sections
    .map(({ title, id, matches }) => {
      const matching = remaining.filter(matches);
      for (const term of matching) remaining.splice(remaining.indexOf(term), 1);
      return { title, id, terms: matching };
    })
    .filter((section) => section.terms.length);
  return { terms, sections: grouped };
}
