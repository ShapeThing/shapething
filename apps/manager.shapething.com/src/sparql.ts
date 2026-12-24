import type { NamedNode } from "@rdfjs/types";
import { DataFactory, Parser } from "n3";
import { SaveConflictError, type Dataset } from "./dataset.ts";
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

type Results = {
  boolean?: boolean;
  results?: { bindings: Record<string, { type: string; value: string }>[] };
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
    extension: "",
  };
}
