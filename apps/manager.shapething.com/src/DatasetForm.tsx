import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import { use, useMemo, useState, type ReactNode } from "react";
import { RdfStore } from "rdf-stores";
import { InterfaceLanguageContext } from "./l10n/L10nProvider.tsx";
import { useDialog } from "./manager/index.tsx";
import shapes from "./dataset.ttl?raw";
import type { SparqlConnection } from "./sparql.ts";

const { namedNode, literal, quad, blankNode } = DataFactory;

const dataset = (local: string) => namedNode(`http://shapething.com/manager/dataset#${local}`);
const http = (local: string) => namedNode(`http://www.w3.org/2011/http#${local}`);
const rdfsLabel = namedNode("http://www.w3.org/2000/01/rdf-schema#label");
const anyUri = namedNode("http://www.w3.org/2001/XMLSchema#anyURI");

// The node the form is about: it is only a name for the settings while they are edited.
const focusNode = namedNode("urn:manager:dataset");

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
      [dataset("queryUrl"), connection?.queryUrl],
      [dataset("updateUrl"), connection?.updateUrl],
      [dataset("baseIri"), connection?.baseIri],
    ],
    connection?.headers,
  );

export function readConnection(graph: RdfStore, id: string): SparqlConnection {
  return {
    id,
    name: value(graph, focusNode, rdfsLabel) ?? "",
    queryUrl: value(graph, focusNode, dataset("queryUrl")) ?? "",
    updateUrl: value(graph, focusNode, dataset("updateUrl")) || undefined,
    baseIri: value(graph, focusNode, dataset("baseIri")) ?? "",
    headers: graph
      .getQuads(focusNode, http("headers"), null, null)
      .map(({ object }) => [
        value(graph, object as Quad_Subject, http("fieldName")) ?? "",
        value(graph, object as Quad_Subject, http("fieldValue")) ?? "",
      ]),
  };
}

// A folder's settings as the form edits them, and back.
type FolderSettings = { name?: string; baseIri?: string };

const folderGraph = (folder?: FolderSettings) =>
  graphOf([
    [rdfsLabel, folder?.name],
    [dataset("baseIri"), folder?.baseIri],
  ]);

export const readFolder = (graph: RdfStore) => ({
  name: value(graph, focusNode, rdfsLabel)?.trim() || undefined,
  baseIri: value(graph, focusNode, dataset("baseIri")) ?? "",
});

// A base IRI for a folder of someone who has none in mind: example.org is reserved for examples, so it
// is nobody's.
export const suggestBaseIri = (folder: string) => {
  const name = folder
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `https://example.org/${name || "data"}/`;
};

const defaultBaseIri = (iri: string) =>
  `dataset:baseIri sh:defaultValue ${JSON.stringify(iri)}^^xsd:anyURI .`;

type DatasetSettingsProps = {
  kind: "sparql" | "folder";
  connection?: SparqlConnection;
  folder?: FolderSettings;
};

// The settings of a dataset as they are, rendered from dataset.ttl as the form edits them. Header
// values stay hidden: an Authorization header is a secret.
export function DatasetSettings({ kind, connection, folder }: DatasetSettingsProps) {
  const interfaceLanguage = use(InterfaceLanguageContext);
  const dataGraph = useMemo(
    () =>
      kind === "sparql" && connection
        ? connectionGraph({
            ...connection,
            headers: connection.headers.map(([name]) => [name, "••••••••"]),
          })
        : folderGraph(folder),
    [kind, connection, folder],
  );
  const nodeShapes = useMemo(() => [dataset(kind)], [kind]);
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

type DatasetFormProps = {
  // The connection or the folder's settings, as the form starts from. A new folder has a base IRI to
  // start with, `suggestedBaseIri`.
  kind: "sparql" | "folder" | "newFolder";
  suggestedBaseIri?: string;
  connection?: SparqlConnection;
  folder?: FolderSettings;
  // What the form leads to, when that fails the form stays open and shows why.
  onSubmit: (dataGraph: RdfStore) => Promise<void>;
  // The embedder's buttons next to the form's own submit button, a Cancel say.
  actions?: ReactNode;
};

// The settings of a dataset, rendered from dataset.ttl as the SHACL renderer renders any form.
export function DatasetForm({
  kind,
  suggestedBaseIri,
  connection,
  folder,
  onSubmit,
  actions,
}: DatasetFormProps) {
  const interfaceLanguage = use(InterfaceLanguageContext);
  const [dataGraph] = useState(() =>
    kind === "sparql" ? connectionGraph(connection) : folderGraph(folder),
  );
  const nodeShapes = useMemo(() => [dataset(kind)], [kind]);
  const shapesGraph = useMemo(
    () => (suggestedBaseIri ? `${shapes}\n${defaultBaseIri(suggestedBaseIri)}` : shapes),
    [suggestedBaseIri],
  );
  const dialog = useDialog();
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
    <div className="app-dataset-form" aria-busy={submitting}>
      <ShaclRenderer
        mode="edit"
        shapesGraph={shapesGraph}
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
        onDirtyChange={dialog?.setDirty}
        formActions={actions}
        onSubmit={submit}
      />
      {error && <p className="app-error">{error}</p>}
    </div>
  );
}
