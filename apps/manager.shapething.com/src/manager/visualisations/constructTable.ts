import type { NamedNode, Quad, Term } from "@rdfjs/types";
import { bestByLanguage, rdf, type BCP47 } from "@shapething/shacl-renderer";
import { factory, termKey } from "../data-model/rdf.ts";
import { selectClause, splitConstruct } from "../data-model/selectClause.ts";
import { parseQuery, templateOf, type Template } from "./parseQuery.ts";
import type { QueryResult } from "./runQuery.ts";

// The column with what the triples of a CONSTRUCT query are about.
export const SUBJECT = rdf("subject").value;

// Whether a column is of a CONSTRUCT query: its name is an IRI, where a variable's never has a colon.
export const isPredicate = (column: string): boolean => column.includes(":");

// Whether a query, of either kind, says which graphs it is over (FROM).
export const hasFrom = (query: string): boolean =>
  (splitConstruct(query) ?? selectClause(query)).from;

// A CONSTRUCT query as the SELECT one that finds its rows, to run where only those are, and the triples
// it makes of each. Undefined for another query.
export async function constructParts(
  query: string,
): Promise<{ select: string; make: (rows: Record<string, Term>[]) => Quad[] } | undefined> {
  const parts = splitConstruct(query);
  if (!parts) return undefined;
  const template = templateOf(await parseQuery(query));
  const variables = new Set(
    template.flatMap((triple) =>
      triple.flatMap((term) => (term.termType === "Variable" ? `?${term.value}` : [])),
    ),
  );
  return {
    select: `${parts.before}SELECT ${[...variables].join(" ") || "*"} ${parts.after}`,
    make: (rows) => rows.flatMap((row, index) => triplesOf(template, row, index)),
  };
}

// As SPARQL has it: a blank node of the template is another one for each row, and a triple with a
// variable that has no value, or a text for a subject, is left out.
function triplesOf(template: Template, row: Record<string, Term>, index: number): Quad[] {
  const value = (term: Template[number][number]): Term | undefined =>
    term.termType === "Variable"
      ? row[term.value]
      : term.termType === "BlankNode"
        ? factory.blankNode(`row${index}-${term.value}`)
        : term;
  return template.flatMap(([s, p, o]) => {
    const subject = value(s);
    const predicate = value(p);
    const object = value(o);
    if (!subject || predicate?.termType !== "NamedNode" || !object) return [];
    if (subject.termType !== "NamedNode" && subject.termType !== "BlankNode") return [];
    return [factory.quad(subject, predicate, object as Quad["object"])];
  });
}

// The triples a CONSTRUCT query makes as rows: one for each subject, with a column for each predicate. A
// subject with several values for one has a row for each, as a SELECT query would find them; of a text
// in several languages, the one in the best of `languages`.
export function constructTable(
  quads: Quad[],
  languages: BCP47[],
): Pick<QueryResult, "variables" | "rows"> {
  const predicates = new Set<string>();
  const subjects = new Map<string, { subject: Term; values: Map<string, Map<string, Term>> }>();
  for (const { subject, predicate, object } of quads) {
    predicates.add(predicate.value);
    const key = termKey(subject);
    let about = subjects.get(key);
    if (!about) subjects.set(key, (about = { subject, values: new Map() }));
    let values = about.values.get(predicate.value);
    if (!values) about.values.set(predicate.value, (values = new Map()));
    const type =
      object.termType === "Literal" ? ` ${object.language || object.datatype.value}` : "";
    values.set(termKey(object) + type, object);
  }
  const rows = [...subjects.values()].flatMap(({ subject, values }) => {
    let found: Record<string, Term>[] = [{ [SUBJECT]: subject }];
    for (const [predicate, terms] of values) {
      const each = inOneLanguage([...terms.values()], languages);
      found = found.flatMap((row) => each.map((term) => ({ ...row, [predicate]: term })));
    }
    return found;
  });
  return { variables: quads.length > 0 ? [SUBJECT, ...predicates] : [], rows };
}

function inOneLanguage(terms: Term[], languages: BCP47[]): Term[] {
  const texts = terms.filter((term) => term.termType === "Literal" && term.language);
  if (texts.length < 2) return terms;
  const best = bestByLanguage(texts, languages) ?? texts[0]!;
  return [best, ...terms.filter((term) => !texts.includes(term))];
}

// A column as the chart keeps it: a predicate as the IRI it is, a variable by its name.
export const columnTerm = (column: string): Term =>
  isPredicate(column) ? (factory.namedNode(column) as NamedNode) : factory.literal(column);
