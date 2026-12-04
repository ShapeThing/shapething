import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import { use, useMemo, useState, type ReactNode } from "react";
import { RdfStore } from "rdf-stores";
import { InterfaceLanguageContext } from "./l10n/L10nProvider.tsx";
import shapes from "./project.ttl?raw";
import type { SparqlConnection } from "./sparql.ts";

const { namedNode, literal, quad, blankNode } = DataFactory;

const project = (local: string) =>
  namedNode(`http://shapething.com/shacl-manager/project#${local}`);
const http = (local: string) => namedNode(`http://www.w3.org/2011/http#${local}`);
const rdfsLabel = namedNode("http://www.w3.org/2000/01/rdf-schema#label");
const anyUri = namedNode("http://www.w3.org/2001/XMLSchema#anyURI");

// The node the form is about: it is only a name for the settings while they are edited.
const focusNode = namedNode("urn:shacl-manager:project");

const value = (graph: RdfStore, subject: Term, predicate: NamedNode) =>
  graph.getQuads(subject, predicate, null, null)[0]?.object.value;

function graphOf(values: [NamedNode, string | undefined][], headers: [string, string][] = []) {
  const graph = RdfStore.createDefault();
  for (const [predicate, object] of values) {
    if (!object) continue;
    const datatype = predicate.equals(rdfsLabel) ? undefined : anyUri;
    graph.addQuad(quad(focusNode, predicate, literal(object, datatype)));
  }
  for (const [name, headerValue] of headers) {
    const header = blankNode();
    graph.addQuad(quad(focusNode, http("headers"), header));
    graph.addQuad(quad(header, http("fieldName"), literal(name)));
    graph.addQuad(quad(header, http("fieldValue"), literal(headerValue)));
  }
  return graph;
}

// A connection as the form edits it, and back. The id is not edited: it stays the connection's.
const connectionGraph = (connection?: SparqlConnection) =>
  graphOf(
    [
      [rdfsLabel, connection?.name],
      [project("queryUrl"), connection?.queryUrl],
      [project("updateUrl"), connection?.updateUrl],
      [project("baseIri"), connection?.baseIri],
    ],
    connection?.headers,
  );

export function readConnection(graph: RdfStore, id: string): SparqlConnection {
  return {
    id,
    name: value(graph, focusNode, rdfsLabel) ?? "",
    queryUrl: value(graph, focusNode, project("queryUrl")) ?? "",
    updateUrl: value(graph, focusNode, project("updateUrl")) || undefined,
    baseIri: value(graph, focusNode, project("baseIri")) ?? "",
    headers: graph
      .getQuads(focusNode, http("headers"), null, null)
      .map(({ object }) => [
        value(graph, object as Quad_Subject, http("fieldName")) ?? "",
        value(graph, object as Quad_Subject, http("fieldValue")) ?? "",
      ]),
  };
}

const baseIriGraph = (baseIri?: string) => graphOf([[project("baseIri"), baseIri]]);

export const readBaseIri = (graph: RdfStore) => value(graph, focusNode, project("baseIri")) ?? "";

type ProjectSettingsProps = {
  kind: "sparql" | "folder";
  connection?: SparqlConnection;
  baseIri?: string;
};

// The settings of a project as they are, rendered from project.ttl as the form edits them. Header
// values stay hidden: an Authorization header is a secret.
export function ProjectSettings({ kind, connection, baseIri }: ProjectSettingsProps) {
  const interfaceLanguage = use(InterfaceLanguageContext);
  const dataGraph = useMemo(
    () =>
      kind === "sparql" && connection
        ? connectionGraph({
            ...connection,
            headers: connection.headers.map(([name]) => [name, "••••••••"]),
          })
        : baseIriGraph(baseIri),
    [kind, connection, baseIri],
  );
  const nodeShapes = useMemo(() => [project(kind)], [kind]);
  return (
    <ShaclRenderer
      mode="view"
      shapesGraph={shapes}
      nodeShapes={nodeShapes}
      dataGraph={dataGraph}
      focusNode={focusNode}
      interfaceLanguage={interfaceLanguage}
      enableInterfaceLanguageSwitcher={false}
      // The predicates the settings are stored as mean nothing to who reads them.
      enableShPathInLabelTitle={false}
      viewModeLabelLayout="columns"
    />
  );
}

type ProjectFormProps = {
  // The connection or the folder's base IRI, as the form starts from.
  kind: "sparql" | "folder";
  connection?: SparqlConnection;
  baseIri?: string;
  // What the form leads to, when that fails the form stays open and shows why.
  onSubmit: (dataGraph: RdfStore) => Promise<void>;
  // The embedder's buttons next to the form's own submit button, a Cancel say.
  actions?: ReactNode;
};

// The settings of a project, rendered from project.ttl as the SHACL renderer renders any form.
export function ProjectForm({ kind, connection, baseIri, onSubmit, actions }: ProjectFormProps) {
  const interfaceLanguage = use(InterfaceLanguageContext);
  const [dataGraph] = useState(() =>
    kind === "sparql" ? connectionGraph(connection) : baseIriGraph(baseIri),
  );
  const nodeShapes = useMemo(() => [project(kind)], [kind]);
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const submit = async ({ dataGraph }: SubmitResult) => {
    setError(undefined);
    setSubmitting(true);
    try {
      await onSubmit(dataGraph);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-project-form" aria-busy={submitting}>
      <ShaclRenderer
        mode="edit"
        shapesGraph={shapes}
        nodeShapes={nodeShapes}
        dataGraph={dataGraph}
        focusNode={focusNode}
        interfaceLanguage={interfaceLanguage}
        enableInterfaceLanguageSwitcher={false}
        // The predicates the settings are stored as mean nothing to who reads them.
        enableShPathInLabelTitle={false}
        // As in the manager: the shapes decide each property's widget, nothing to switch.
        enableWidgetSwitching={false}
        enableLogicalBranchSwitching={false}
        settleTimeout={0}
        formActions={actions}
        onSubmit={submit}
      />
      {error && <p className="app-error">{error}</p>}
    </div>
  );
}
