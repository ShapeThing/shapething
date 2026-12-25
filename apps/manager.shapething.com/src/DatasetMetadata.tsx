import type { NamedNode, Quad } from "@rdfjs/types";
import { Localized, useLocalization } from "@fluent/react";
import {
  rdf,
  ShaclRenderer,
  wellKnownPrefixes,
  type SubmitResult,
} from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import { use, useEffect, useMemo, useRef, useState } from "react";
import { RdfStore } from "rdf-stores";
import { fileGraph, SaveConflictError, type Dataset, type MetadataFile } from "./dataset.ts";
import { InterfaceLanguageContext } from "./l10n/L10nProvider.tsx";
import { dcatDataset } from "./manager/index.tsx";
import metadataForm from "./metadata.edit.ttl?raw";
import metadataShared from "./metadata.ttl?raw";
import metadataView from "./metadata.view.ttl?raw";

const { namedNode, quad } = DataFactory;

// Viewing and editing each have a shape of their own.
const viewNodeShapes = [namedNode("http://shapething.com/manager/metadata-meta#datasetView")];
const viewShapes = `${metadataShared}\n${metadataView}`;
const editNodeShapes = [namedNode("http://shapething.com/manager/metadata-meta#datasetForm")];
const editShapes = `${metadataShared}\n${metadataForm}`;

function graphOf(quads: Quad[]) {
  const graph = RdfStore.createDefault();
  for (const { subject, predicate, object } of quads) {
    graph.addQuad(quad(subject, predicate, object));
  }
  return graph;
}

// What both renderers share, as in DatasetForm.tsx.
function useRendererSettings() {
  const interfaceLanguage = use(InterfaceLanguageContext);
  return {
    interfaceLanguage,
    contentLanguage: interfaceLanguage,
    enableInterfaceLanguageSwitcher: false,
    enableShPathInLabelTitle: false,
    // What the shape does not declare shows too, in its missing properties group.
    enableMissingShapesGeneration: true,
  } as const;
}

// The dataset's metadata as it is, rendered from metadata.view.ttl.
export function DatasetMetadata({ metadata }: { metadata: MetadataFile }) {
  const settings = useRendererSettings();
  const dataGraph = useMemo(() => graphOf(metadata.quads), [metadata]);
  return (
    <ShaclRenderer
      {...settings}
      mode="view"
      nodeShapes={viewNodeShapes}
      shapesGraph={viewShapes}
      dataGraph={dataGraph}
      focusNode={metadata.iri}
      enableContentLanguageSwitcher={false}
      viewModeLabelLayout="columns"
    />
  );
}

// The graph new metadata is written to: metadata, unless there is another graph by that name.
async function newMetadataGraph(dataset: Dataset): Promise<NamedNode> {
  for (let count = 1; ; count++) {
    const graph = fileGraph(dataset, count === 1 ? "metadata" : `metadata-${count}`);
    if (!(await dataset.hasGraph(graph))) return graph;
  }
}

type DatasetMetadataDialogProps = {
  dataset: Dataset;
  // Without it the dataset has none yet: saving makes its graph.
  metadata?: MetadataFile;
  onSaved: () => void;
  onClose: () => void;
};

// Editing the metadata, in a dialog that is open from mount. It is saved when it is submitted.
export function DatasetMetadataDialog({
  dataset,
  metadata,
  onSaved,
  onClose,
}: DatasetMetadataDialogProps) {
  const { l10n } = useLocalization();
  const settings = useRendererSettings();
  const dialog = useRef<HTMLDialogElement>(null);
  const [focusNode] = useState(() => namedNode(dataset.baseIri()));
  const [dataGraph] = useState(() =>
    graphOf(metadata?.quads ?? [quad(focusNode, rdf("type"), dcatDataset)]),
  );
  // New metadata starts out with the name the dataset goes by. As a default value: the form then takes
  // the dataset for a new resource, and does not ask for what is missing before it is submitted.
  const [shapes] = useState(() =>
    metadata
      ? editShapes
      : `${editShapes}\nmeta:title sh:defaultValue ${JSON.stringify(dataset.name)} .`,
  );
  const [error, setError] = useState<unknown>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const submit = async ({ dataGraph }: SubmitResult) => {
    setError(undefined);
    setSubmitting(true);
    try {
      const file = metadata?.file ?? (await newMetadataGraph(dataset));
      const quads = dataGraph
        .getQuads()
        .map(({ subject, predicate, object }) => quad(subject, predicate, object, file));
      await dataset.saveGraph(
        file,
        metadata?.quads ?? [],
        quads,
        metadata ? undefined : wellKnownPrefixes,
      );
      onSaved();
    } catch (error) {
      setError(error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="app-dialog app-dialog--metadata"
      // The renderer's own modals are <dialog>s too, and their close events bubble up to here.
      onClose={(event) => event.target === dialog.current && onClose()}
    >
      <h2>
        <Localized id="metadata-edit" />
      </h2>
      <div className="app-dataset-form" aria-busy={submitting}>
        <ShaclRenderer
          {...settings}
          mode="edit"
          nodeShapes={editNodeShapes}
          shapesGraph={shapes}
          dataGraph={dataGraph}
          focusNode={focusNode}
          // As in the manager: the shapes decide each property's widget, nothing to switch.
          enableWidgetSwitching={false}
          enableLogicalBranchSwitching={false}
          settleTimeout={0}
          // In the renderer's form, whose own strings don't have the app's.
          formActions={
            <button type="button" className="st-button" onClick={() => dialog.current?.close()}>
              {l10n.getString("cancel")}
            </button>
          }
          onSubmit={submit}
        />
        {error !== undefined && (
          <p className="app-error" role="alert">
            {error instanceof SaveConflictError ? (
              <Localized id="save-conflict" vars={{ kind: dataset.kind }} />
            ) : (
              <Localized
                id="save-failed"
                vars={{ error: error instanceof Error ? error.message : String(error) }}
              />
            )}
          </p>
        )}
      </div>
    </dialog>
  );
}
