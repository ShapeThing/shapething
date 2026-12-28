import { SparqlEditor, type Suggest } from "@shapething/sparql-editor";
import "@shapething/sparql-editor/style.css";
import { useState } from "react";

// Asked while you type. This looks up the properties that things of the same type have.
const suggest: Suggest = async ({ position, text, about }) => {
  if (position !== "predicate") return [];
  const properties = await select(`SELECT ?property (COUNT(*) AS ?count) WHERE {
    ${about.types.map((type) => `?subject a <${type}> .`).join("\n")}
    ?subject ?property ?value .
    FILTER(CONTAINS(LCASE(STR(?property)), ${JSON.stringify(text.toLowerCase())}))
  }
  GROUP BY ?property
  ORDER BY DESC(?count)`);
  return properties.map(({ property, count }) => ({
    term: property,
    count: Number(count.value),
  }));
};

export function QueryForm() {
  const [query, setQuery] = useState("");
  return (
    <SparqlEditor
      value={query}
      onChange={setQuery}
      // Ctrl+Enter or Cmd+Enter.
      onRun={(query) => select(query).then(show)}
      // Picking a term with one of these adds its PREFIX to the query.
      knownPrefixes={{ schema: "http://schema.org/" }}
      suggest={suggest}
    />
  );
}
