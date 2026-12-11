// Entries for the search that aren't pages: each term of the ontology, at its entry on
// /documentation/ontology. On that long page one term is a small part of the text, so the page would
// rank low for it; as an entry of its own it ranks as the answer. The search integration in
// astro.config.mjs adds these to the index after the build, and removes this file.
import { compact, getOntology, localName, ontologyHref } from "../data/ontology";

export async function GET() {
  const { sections } = await getOntology();
  const records = sections.flatMap((section) =>
    section.terms.map((term) => {
      const name = localName(term.id);
      const label = term.data.label ?? name;
      return {
        url: `${ontologyHref}#${name}`,
        content: [label, compact(term.id), term.data.comment].filter(Boolean).join(". "),
        language: "en",
        meta: { title: `${label} (${compact(term.id)})`, section: `Ontology: ${section.title}` },
      };
    }),
  );
  return Response.json(records);
}
