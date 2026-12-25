import type { Literal, NamedNode } from "@rdfjs/types";
import { rdf, type BCP47 } from "@shapething/shacl-renderer";
import type { Suggestion, SuggestRequest } from "@shapething/sparql-editor";
import { commonLabels, labelsIn } from "./labelFunction.ts";
import type { QueryResult, RunQuery } from "./runQuery.ts";
import { rank, type Candidate } from "./suggestTerms.ts";

// Of the properties, classes or values there are, the most used.
const MOST = 200;

// How much has to be typed before things are looked up by name: with less it finds anything.
const SHORTEST = 2;

const iri = (value: string) => `<${value.replace(/[<>"{}|^`\\\s]/g, encodeURIComponent)}>`;

// What the query says of ?thing, as a pattern.
function patternOf({ iri: name, types, properties, objectOf }: SuggestRequest["about"]): string {
  return [
    ...(name ? [`VALUES ?thing { ${iri(name)} }`] : []),
    ...types.map((type) => `?thing a ${iri(type)} .`),
    ...properties.map((property, index) => `?thing ${iri(property)} ?has${index} .`),
    ...objectOf.map((property, index) => `?of${index} ${iri(property)} ?thing .`),
  ].join("\n  ");
}

const labels = commonLabels.map(({ value }) => iri(value)).join("|");

// The query for the terms that fit: ?term, and ?count for what is counted.
function queryFor(request: SuggestRequest): string | undefined {
  const { position, about, predicate, graphs = [], text, namespace } = request;
  const from = graphs.map((graph) => `FROM ${iri(graph)}\n`).join("");
  const count = (pattern: string) => `SELECT ?term (COUNT(DISTINCT ?thing) AS ?count)
${from}WHERE {
  ${patternOf(about)}
  ${pattern}
}
GROUP BY ?term
ORDER BY DESC(?count)
LIMIT ${MOST}`;
  // Where it is typed, as there can be any number of values and things.
  const typed = JSON.stringify(text.toLowerCase());
  const named = `FILTER (CONTAINS(LCASE(STR(?term)), ${typed}) || EXISTS {
    ?term ${labels} ?name . FILTER (CONTAINS(LCASE(STR(?name)), ${typed})) })
  ${namespace === undefined ? "" : `FILTER (STRSTARTS(STR(?term), ${JSON.stringify(namespace)}))`}`;

  if (position === "predicate") return count("?thing ?term ?value .");
  if (position === "value" && predicate === rdf("type").value) return count("?thing a ?term .");
  if (position === "value" && predicate) {
    return count(
      `?thing ${iri(predicate)} ?term .
  FILTER (!isBlank(?term))${text ? `\n  ${named}` : ""}`,
    );
  }
  if (text.length < SHORTEST && !namespace) return undefined;
  const pattern = patternOf(about).replaceAll("?thing", "?term");
  return `SELECT DISTINCT ?term
${from}WHERE {
  ${pattern || "?term a ?type ."}
  FILTER (isIRI(?term))
  ${named}
}
LIMIT ${MOST}`;
}

// Suggestions from a SPARQL endpoint: by the queries it answers, as the dataset is not read. It knows
// what the data has, not what the shapes say it can have.
export function suggestAt(runQuery: RunQuery) {
  // What was asked before, as every character asks again.
  const asked = new Map<string, Promise<QueryResult>>();

  return async (request: SuggestRequest, languages: BCP47[]): Promise<Suggestion[]> => {
    const query = queryFor(request);
    if (!query) return [];
    let answer = asked.get(query);
    if (!answer) {
      // Not for every character of a word that is typed on.
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (request.signal.aborted) return [];
      answer = runQuery(query, languages);
      asked.set(query, answer);
      answer.catch(() => asked.delete(query));
    }
    const { rows, describe } = await answer;
    const terms = rows.flatMap(({ term, count }) =>
      term?.termType === "NamedNode" || term?.termType === "Literal"
        ? [{ term: term as NamedNode | Literal, ...(count && { count: Number(count.value) }) }]
        : [],
    );
    if (request.signal.aborted) return [];
    const store = await describe(
      terms.flatMap(({ term }) => (term.termType === "NamedNode" ? [term] : [])),
    );
    const labelOf = labelsIn(store, languages);
    const candidates = terms.map(({ term, count }): Candidate =>
      term.termType === "Literal"
        ? { term, count }
        : {
            term,
            count,
            label: labelOf(term),
            names: commonLabels
              .flatMap((path) => store.getQuads(term, path))
              .map(({ object }) => object.value),
          },
    );
    return rank(candidates, request).map(({ term, label, count }) => ({ term, label, count }));
  };
}
