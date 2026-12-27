import type { NamedNode, Term } from "@rdfjs/types";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { SaveConflictError, type Dataset } from "./dataset.ts";
import type { BCP47 } from "@shapething/shacl-renderer";
import {
  commonLabels,
  constructParts,
  constructResult,
  hasFrom,
  type QueryResult,
} from "./manager/index.tsx";
import { sparqlSave } from "./sparqlDiff.ts";

// A SPARQL endpoint as a dataset: its named graphs under the base IRI are the data models. The
// connection is kept in this browser, its headers (an Authorization header, say) included.
export type SparqlConnection = {
  id: string;
  name: string;
  queryUrl: string;
  // Where updates go, when not to the query URL.
  updateUrl?: string;
  baseIri: string;
  headers: [name: string, value: string][];
};

const CONNECTIONS_KEY = "manager:sparql-datasets";

export const listConnections = (): SparqlConnection[] => {
  try {
    return JSON.parse(localStorage.getItem(CONNECTIONS_KEY) ?? "[]");
  } catch {
    return [];
  }
};

// Adds the connection, or replaces the one with its id.
export function saveConnection(connection: SparqlConnection) {
  const others = listConnections().filter(({ id }) => id !== connection.id);
  localStorage.setItem(CONNECTIONS_KEY, JSON.stringify([...others, connection]));
}

export function forgetConnection(id: string) {
  const others = listConnections().filter((connection) => connection.id !== id);
  localStorage.setItem(CONNECTIONS_KEY, JSON.stringify(others));
}

export const findConnection = (id: string) => listConnections().find((c) => c.id === id);

const iri = (term: NamedNode | string) => `<${typeof term === "string" ? term : term.value}>`;

async function request(
  connection: SparqlConnection,
  url: string,
  contentType: string,
  body: string,
  accept?: string,
): Promise<Response> {
  const headers = new Headers(connection.headers.filter(([name]) => name.trim()));
  headers.set("Content-Type", contentType);
  if (accept) headers.set("Accept", accept);
  const response = await fetch(url, { method: "POST", headers, body });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`${response.status} ${response.statusText} ${text}`.trim());
  }
  return response;
}

const query = (connection: SparqlConnection, sparql: string, accept: string) =>
  request(connection, connection.queryUrl, "application/sparql-query", sparql, accept);

type ResultTerm = { type: string; value: string; datatype?: string; "xml:lang"?: string };
type Results = {
  head?: { vars?: string[] };
  boolean?: boolean;
  results?: { bindings: Record<string, ResultTerm>[] };
};

async function select(connection: SparqlConnection, sparql: string): Promise<Results> {
  const response = await query(connection, sparql, "application/sparql-results+json");
  return response.json();
}

// The named graphs under the base IRI.
export async function listGraphs(connection: SparqlConnection): Promise<NamedNode[]> {
  const { results } = await select(
    connection,
    `SELECT DISTINCT ?g WHERE { GRAPH ?g { ?s ?p ?o } FILTER(STRSTARTS(STR(?g), ${JSON.stringify(connection.baseIri)})) }`,
  );
  return (results?.bindings ?? [])
    .filter(({ g }) => g?.type === "uri")
    .map(({ g }) => DataFactory.namedNode(g.value));
}

const resultTerm = ({ type, value, datatype, "xml:lang": language }: ResultTerm): Term =>
  type === "uri"
    ? DataFactory.namedNode(value)
    : type === "bnode"
      ? DataFactory.blankNode(value)
      : DataFactory.literal(
          value,
          language || (datatype ? DataFactory.namedNode(datatype) : undefined),
        );

// A saved query over the dataset: the named graphs under the base IRI, which the request names (SPARQL
// Protocol), as an endpoint can have others and its default graph can be empty. A query with a FROM
// names its own graphs, which the request's would replace.
async function queryGraphs(
  connection: SparqlConnection,
  sparql: string,
  languages: BCP47[],
): Promise<QueryResult> {
  // A CONSTRUCT query by its rows: the same table as one over a folder.
  const construct = await constructParts(sparql);
  const form = new URLSearchParams({ query: construct?.select ?? sparql });
  if (!hasFrom(sparql)) {
    for (const { value } of await listGraphs(connection)) {
      form.append("default-graph-uri", value);
      form.append("named-graph-uri", value);
    }
  }
  const response = await request(
    connection,
    connection.queryUrl,
    "application/x-www-form-urlencoded",
    form.toString(),
    "application/sparql-results+json",
  );
  const { head, results }: Results = await response.json();
  const rows = (results?.bindings ?? []).map((row) =>
    Object.fromEntries(Object.entries(row).map(([name, term]) => [name, resultTerm(term)])),
  );
  return {
    ...(construct
      ? constructResult(construct, rows, languages)
      : { variables: head?.vars ?? [], rows }),
    describe: (iris) => describe(connection, iris),
  };
}

// What decides the page of a thing, and what it is called (see QueryResult.describe), per graph under the base IRI.
async function describe(connection: SparqlConnection, iris: NamedNode[]): Promise<RdfStore> {
  const store = RdfStore.createDefault();
  if (iris.length === 0) return store;
  const { results } = await select(
    connection,
    `PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX owl: <http://www.w3.org/2002/07/owl#>
PREFIX sh: <http://www.w3.org/ns/shacl#>
SELECT DISTINCT ?g ?s ?p ?o WHERE {
  {
    VALUES ?s { ${iris.map(iri).join(" ")} }
    GRAPH ?g { ?s ?p ?o }
    FILTER (?p IN (rdf:type, rdfs:domain, rdfs:subClassOf, rdfs:subPropertyOf, ${commonLabels.map(iri).join(", ")}))
  } UNION {
    VALUES ?iri { ${iris.map(iri).join(" ")} }
    GRAPH ?in { ?iri rdf:type|rdfs:domain ?s }
    GRAPH ?g { ?s ?p ?o }
    FILTER (?p IN (rdf:type, rdfs:domain, rdfs:subClassOf, rdfs:subPropertyOf))
  } UNION {
    VALUES ?o { owl:Ontology sh:ShapesGraph }
    GRAPH ?g { ?s ?p ?o }
    FILTER (?p = rdf:type)
  }
  FILTER (STRSTARTS(STR(?g), ${JSON.stringify(connection.baseIri)}))
}`,
  );
  for (const { g, s, p, o } of results?.bindings ?? []) {
    if (!g || !s || !p || !o) continue;
    store.addQuad(
      DataFactory.quad(
        resultTerm(s) as NamedNode,
        resultTerm(p) as NamedNode,
        resultTerm(o) as NamedNode,
        resultTerm(g) as NamedNode,
      ),
    );
  }
  return store;
}

export function sparqlDataset(connection: SparqlConnection): Dataset {
  return {
    kind: "sparql",
    id: connection.id,
    get name() {
      return connection.name;
    },
    configuredName: () => connection.name,
    baseIri: () => connection.baseIri,
    configuredBaseIri: () => connection.baseIri,
    saveSettings: async ({ name, baseIri }) => {
      if (name) connection.name = name;
      connection.baseIri = baseIri.toString();
      saveConnection(connection);
    },
    listGraphs: () => listGraphs(connection),
    hasGraph: async (graph) =>
      !!(await select(connection, `ASK { GRAPH ${iri(graph)} { ?s ?p ?o } }`)).boolean,
    readGraph: async (graph) => {
      const response = await query(
        connection,
        `CONSTRUCT { ?s ?p ?o } WHERE { GRAPH ${iri(graph)} { ?s ?p ?o } }`,
        "application/n-triples, text/turtle;q=0.9",
      );
      const triples = new Parser().parse(await response.text());
      return triples.map((quad) =>
        DataFactory.quad(quad.subject, quad.predicate, quad.object, graph),
      );
    },
    query: (sparql, languages) => queryGraphs(connection, sparql, languages),
    // An endpoint keeps no prefixes per graph.
    prefixes: async () => ({}),
    // Only what changed is written, and only when what it changes is still as it was read: else
    // someone changed the graph at the endpoint since, and writing would undo that.
    saveGraph: async (graph, before, after) => {
      const save = sparqlSave(graph.value, before, after);
      if (!save) return;
      if (!(await select(connection, save.check)).boolean) throw new SaveConflictError();
      await request(
        connection,
        connection.updateUrl || connection.queryUrl,
        "application/sparql-update",
        save.update,
      );
    },
    deleteGraph: async (graph) => {
      await request(
        connection,
        connection.updateUrl || connection.queryUrl,
        "application/sparql-update",
        `DROP GRAPH ${iri(graph)}`,
      );
    },
    extension: "",
  };
}
