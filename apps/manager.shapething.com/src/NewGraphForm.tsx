import type { NamedNode } from "@rdfjs/types";
import { rdf, ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import { use, useMemo, useState, type ReactNode } from "react";
import { InterfaceLanguageContext } from "./l10n/L10nProvider.tsx";
import { useDialog } from "./manager/index.tsx";
import shapes from "./newGraph.ttl?raw";

const { namedNode } = DataFactory;

const graph = (local: string) => namedNode(`http://shapething.com/manager/new-graph#${local}`);
const rdfType = rdf("type");

// The node the form is about: it is only a name for the graph while it is created. Its starting
// rdf:type(s) and the kinds the form offers are declared in newGraph.ttl, the same file the form is
// rendered from - read as both the shapes and the data it starts with, as the renderer's own
// fixtures are.
const focusNode = namedNode("urn:manager:new-graph");

type NewGraphFormProps = {
  // A folder's graphs are files, an endpoint's named graphs: the words the form names them by.
  kind: "sparql" | "folder";
  // The path and the rdf:type(s) the graph is made with.
  onSubmit: (graph: { file: string; types: NamedNode[] }) => Promise<void>;
  // The embedder's buttons next to the form's own submit button, a Cancel say.
  actions?: ReactNode;
};

// A new graph, rendered from newGraph.ttl as the SHACL renderer renders any form.
export function NewGraphForm({ kind, onSubmit, actions }: NewGraphFormProps) {
  const interfaceLanguage = use(InterfaceLanguageContext);
  const nodeShapes = useMemo(() => [graph(kind)], [kind]);
  const dialog = useDialog();
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const submit = async ({ dataGraph }: SubmitResult) => {
    const file = dataGraph.getQuads(focusNode, graph("file"), null, null)[0]?.object.value;
    const types = dataGraph
      .getQuads(focusNode, rdfType, null, null)
      .map(({ object }) => object)
      .filter((object): object is NamedNode => object.termType === "NamedNode");
    if (!file) return;
    setError(undefined);
    setSubmitting(true);
    try {
      await onSubmit({ file, types });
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
        shapesGraph={shapes}
        nodeShapes={nodeShapes}
        dataGraph={shapes}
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
