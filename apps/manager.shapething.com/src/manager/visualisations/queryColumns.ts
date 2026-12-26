import type { Term } from "@rdfjs/types";
import { shui, type BCP47 } from "@shapething/shacl-renderer";
import { st } from "../hierarchy/roles.ts";
import { isPredicate, SUBJECT } from "./constructTable.ts";
import { commonLabels } from "./labelFunction.ts";
import { originsOf, parseQuery, templateOf, type Origin, type ParsedQuery } from "./parseQuery.ts";
import type { QueryResult, RunQuery } from "./runQuery.ts";

// A column of a query's result, with what is known of it to choose one by.
export type QueryColumn = {
  name: string;
  // Some of its values.
  values: Term[];
  // The property roles of what its values are of, by their IRI.
  roles: string[];
  // The column whose things it has the names of.
  names?: string;
};

const labelRole = shui("LabelRole").value;
const startRole = st("StartDateRole").value;
const endRole = st("EndDateRole").value;
const descriptionRole = shui("DescriptionRole").value;
const depictionRole = shui("DepictionRole").value;
const colorRole = st("ColorRole").value;

// The roles of common properties, for a dataset without a shape that says so.
const commonRoles: Record<string, string> = {
  ...Object.fromEntries(commonLabels.map(({ value }) => [value, labelRole])),
  "https://schema.org/startDate": startRole,
  "http://schema.org/startDate": startRole,
  "https://schema.org/endDate": endRole,
  "http://schema.org/endDate": endRole,
  "http://www.w3.org/2000/01/rdf-schema#comment": descriptionRole,
  "http://purl.org/dc/terms/description": descriptionRole,
  "https://schema.org/description": descriptionRole,
  "http://schema.org/description": descriptionRole,
  "http://xmlns.com/foaf/0.1/depiction": depictionRole,
  "https://schema.org/image": depictionRole,
  "http://schema.org/image": depictionRole,
  "https://schema.org/color": colorRole,
  "http://schema.org/color": colorRole,
};

// The shui:propertyRoles the shapes of the dataset give the predicates, by the IRI of those.
export type PredicateRoles = Map<string, string[]>;

const iri = (value: string) => `<${value.replace(/[<>"{}|^`\\\s]/g, encodeURIComponent)}>`;

async function readRoles(predicates: string[], runQuery: RunQuery): Promise<PredicateRoles> {
  const roles: PredicateRoles = new Map();
  const add = (predicate: string, role: string) => {
    const known = roles.get(predicate) ?? [];
    if (!known.includes(role)) roles.set(predicate, [...known, role]);
  };
  if (predicates.length > 0) {
    // No shapes to read is no reason not to go on without.
    const found = await runQuery(
      `PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX sh: <http://www.w3.org/ns/shacl#>
PREFIX shui: <http://www.w3.org/ns/shacl-ui/>
SELECT DISTINCT ?path ?role WHERE {
  VALUES ?path { ${predicates.map(iri).join(" ")} }
  ?property shui:propertyRole ?role ;
    sh:path|(sh:path/sh:alternativePath/rdf:rest*/rdf:first) ?path .
}`,
      [],
    ).catch((error: unknown) => {
      console.warn("[manager] No property roles for the columns of a query:", error);
      return undefined;
    });
    for (const { path, role } of found?.rows ?? []) if (path && role) add(path.value, role.value);
  }
  for (const predicate of predicates) {
    if (!roles.has(predicate) && commonRoles[predicate]) add(predicate, commonRoles[predicate]);
  }
  return roles;
}

// A query's columns: its result, and by its text the properties they are the values of.
export async function queryColumns(
  query: string,
  result: QueryResult,
  runQuery: RunQuery,
): Promise<QueryColumn[]> {
  // The engine that ran it may read more than the parser here.
  const parsed = await parseQuery(query).catch(() => undefined);
  const sources = parsed ? sourcesOf(parsed, result.variables) : new Map<string, Source>();
  const predicates = new Set([...sources.values()].flatMap((source) => [...source.predicates]));
  return describeColumns(result, sources, await readRoles([...predicates], runQuery));
}

// Which variables of the query a column has the values of, and the predicates those are of.
type Source = { variables: Set<string>; predicates: Set<string>; origins: Origin[] };

function sourcesOf(parsed: ParsedQuery, columns: string[]): Map<string, Source> {
  const origins = originsOf(parsed);
  const template = parsed.root.subType === "construct" ? templateOf(parsed) : [];
  return new Map(
    columns.map((column) => {
      const start = isPredicate(column)
        ? template.flatMap(([subject, predicate, object]) => {
            const term = column === SUBJECT ? subject : predicate.value === column && object;
            return term && term.termType === "Variable" ? [term.value] : [];
          })
        : [column];
      // And those it is made of. Grows while it is walked.
      const variables = new Set(start);
      const found: Origin[] = [];
      for (const variable of variables) {
        const origin = origins.get(variable);
        if (!origin) continue;
        found.push(origin);
        // A label is a text of its own, not the thing it is of.
        if (!origin.functions.has(st("label").value)) {
          for (const made of origin.made) variables.add(made);
        }
      }
      const predicates = new Set(found.flatMap((origin) => [...origin.predicates]));
      if (isPredicate(column) && column !== SUBJECT) predicates.add(column);
      return [column, { variables, predicates, origins: found }];
    }),
  );
}

export function describeColumns(
  { variables, rows }: Pick<QueryResult, "variables" | "rows">,
  sources: Map<string, Source>,
  roles: PredicateRoles,
): QueryColumn[] {
  const columnOf = (variable: string, but: string) =>
    variables.find((column) => column !== but && sources.get(column)?.variables.has(variable));
  return variables.map((name) => {
    const source = sources.get(name);
    const rolesOf = (predicate: string) => roles.get(predicate) ?? [];
    const found = new Set([...(source?.predicates ?? [])].flatMap(rolesOf));
    // The things it is the label of, by st:label or by a property with that role.
    const named = (source?.origins ?? []).flatMap(({ functions, subjects }) => {
      const thing = functions.get(st("label").value);
      if (thing) found.add(labelRole);
      return [
        ...(thing ? [thing] : []),
        ...[...subjects].flatMap(([predicate, things]) =>
          rolesOf(predicate).includes(labelRole) ? [...things] : [],
        ),
      ];
    });
    return {
      name,
      values: valuesOf(rows, name),
      roles: [...found],
      names: named.map((thing) => columnOf(thing, name)).find((column) => column !== undefined),
    };
  });
}

// Enough to say what kind they are, and to show one.
function valuesOf(rows: QueryResult["rows"], column: string): Term[] {
  const values: Term[] = [];
  for (const row of rows) {
    if (row[column]) values.push(row[column]);
    if (values.length === 20) break;
  }
  return values;
}

// The result of a query and its columns, for the editor.
export async function readColumns(
  query: string,
  runQuery: RunQuery,
  languages: BCP47[],
): Promise<QueryColumn[]> {
  return queryColumns(query, await runQuery(query, languages), runQuery);
}
