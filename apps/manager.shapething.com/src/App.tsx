import { Localized, useLocalization } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import {
  changesRoles,
  ShaclManager,
  type GraphLink,
  type GraphSuggestion,
} from "./manager/index.tsx";
import { rdf, sh, wellKnownPrefixes } from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import { startTransition, Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import {
  foldersSupported,
  forgetFolder,
  listFolders,
  openFolder,
  rememberBaseIri,
  rememberedBaseIris,
} from "./folder.ts";
import {
  dataModelSource,
  fileGraph,
  fileLabel,
  listDatasetGraphs,
  datasetParam,
  SaveConflictError,
  type DataModelFile,
  type DatasetGraphs,
  type DataModelSource,
  type Dataset,
} from "./dataset.ts";
import {
  findConnection,
  forgetConnection,
  listConnections,
  listGraphs,
  saveConnection,
  sparqlDataset,
  type SparqlConnection,
} from "./sparql.ts";
import { CORS_PROXY_URL } from "./corsProxy.ts";
import { ErrorBoundary } from "./ErrorBoundary.tsx";
import { FileBrowser } from "./FileBrowser.tsx";
import { GitPanel } from "./GitPanel.tsx";
import { L10nProvider } from "./l10n/L10nProvider.tsx";
import { AppLanguageProvider, AppSettingsButton, useAppLanguage } from "./language.tsx";
import { NewGraphForm } from "./NewGraphForm.tsx";
import { DatasetForm, DatasetSettings, readBaseIri, readConnection } from "./DatasetForm.tsx";

// The dataset and data model are kept in the query string; the hash belongs to the manager.
const readParam = (name: string) => new URLSearchParams(location.search).get(name) ?? undefined;

// file is the path of the data model in the dataset, not its graph name, so it follows the base
// IRI.
const paramsQuery = (params: { dataset?: Dataset; file?: string }) => {
  const search = new URLSearchParams();
  if (params.dataset) search.set("dataset", datasetParam(params.dataset));
  if (params.file) search.set("file", params.file);
  return search.size ? `?${search}` : "";
};

// The manager's page (the hash) is kept for the same file, as on a reload; another graph opens on
// its start page, or on the page it is opened at.
function writeParams(
  params: { dataset?: Dataset; file?: string },
  { keepPage = true, page }: { keepPage?: boolean; page?: string } = {},
) {
  const hash = !params.file ? "" : page ? `#${page}` : keepPage ? location.hash : "";
  history.replaceState(null, "", `${location.pathname}${paramsQuery(params)}${hash}`);
}

// dataset=folder:{name} or dataset=sparql:{id}.
const parseDatasetParam = (value?: string) => {
  const match = value?.match(/^(folder|sparql):(.+)$/);
  return match ? { kind: match[1] as Dataset["kind"], id: match[2] } : undefined;
};

// Reopens the dataset of the last visit; a folder only when the browser still has permission for
// it.
const initialDataset: Promise<Dataset | undefined> = (() => {
  const param = parseDatasetParam(readParam("dataset"));
  if (param?.kind === "sparql") {
    const connection = findConnection(param.id);
    return Promise.resolve(connection && sparqlDataset(connection));
  }
  return param && foldersSupported
    ? openFolder(param.id, { interactive: false }).catch(() => undefined)
    : Promise.resolve(undefined);
})();

// The app's chrome and the manager both take the interface language from here, chosen in the
// settings dialog (see language.tsx).
export function App() {
  return (
    <AppLanguageProvider>
      <AppInLanguage />
    </AppLanguageProvider>
  );
}

function AppInLanguage() {
  const { languages } = useAppLanguage();
  // The outer boundary only while the interface's bundles load, which the built-in ones do at once.
  return (
    <Suspense fallback={null}>
      <L10nProvider languages={languages}>
        <Suspense
          fallback={
            <div className="app-message">
              <Localized id="loading" />
            </div>
          }
        >
          <Shell />
        </Suspense>
      </L10nProvider>
    </Suspense>
  );
}

// Made once, outside render: Shell suspends on it before it first commits, and React drops the state
// of a render that never committed, so a promise made in useState would be made anew on every retry.
const initialFolders = listFolders();

function Shell() {
  const [dataset, setDataset] = useState<Dataset | undefined>(use(initialDataset));
  // The folders the browser keeps a connection to. Read again each time the start screen shows: a
  // folder opened since is one of them now.
  const [folders, setFolders] = useState(initialFolders);
  const [error, setError] = useState<string>();
  // The base IRI the dataset sets, kept here so the workspace starts over when it changes.
  const [baseIri, setBaseIri] = useState(() => dataset?.configuredBaseIri());
  // Bumped when an endpoint's connection changes, which starts the workspace over too.
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);

  // For the recent folders on the start screen.
  useEffect(() => {
    if (dataset?.kind === "folder" && baseIri) rememberBaseIri(dataset.id, baseIri);
  }, [dataset, baseIri]);

  const show = (opened: Dataset) => {
    writeParams({ dataset: opened });
    setDataset(opened);
    setBaseIri(opened.configuredBaseIri());
    setEditing(false);
  };

  const openFolderDataset = async (name?: string) => {
    setError(undefined);
    const opened = await openFolder(name, { interactive: true }).catch((error: unknown) => {
      setError(String(error));
      return undefined;
    });
    if (opened) show(opened);
  };

  const close = () => {
    setFolders(listFolders());
    writeParams({});
    setDataset(undefined);
    setBaseIri(undefined);
    setEditing(false);
  };

  if (!dataset) {
    return (
      <DatasetPicker
        folders={folders}
        onOpenFolder={openFolderDataset}
        onOpenEndpoint={(connection) => show(sparqlDataset(connection))}
        error={error}
      />
    );
  }

  const onSaved = (saved: string) => {
    // The files are other graphs now, a chosen one is chosen again.
    writeParams({ dataset });
    setBaseIri(saved);
    setEditing(false);
  };

  // Asked for once per folder, on a page of its own: after that it is in the folder's .config, and
  // changed in a dialog over the folder. An endpoint is given its base IRI when it is connected.
  if (!baseIri) {
    return (
      <div className="app-start">
        <h1 className="app-start__title">
          <img src="/logo.svg" alt="" className="app-logo" /> {dataset.name}
        </h1>
        <BaseIriForm dataset={dataset} onSaved={onSaved} onCancel={close} />
      </div>
    );
  }

  return (
    <>
      <Workspace
        key={`${datasetParam(dataset)} ${baseIri} ${revision}`}
        dataset={dataset}
        onClose={close}
        onEdit={() => setEditing(true)}
      />
      {editing &&
        (dataset.kind === "sparql" ? (
          <SparqlDialog
            current={findConnection(dataset.id)}
            onSaved={(saved) => {
              writeParams({ dataset });
              setDataset(sparqlDataset(saved));
              setBaseIri(saved.baseIri);
              setRevision((revision) => revision + 1);
              setEditing(false);
            }}
            onClose={() => setEditing(false)}
          />
        ) : (
          <BaseIriDialog
            dataset={dataset}
            current={baseIri}
            onSaved={onSaved}
            onClose={() => setEditing(false)}
          />
        ))}
    </>
  );
}

// Changing the base IRI: the form in a dialog, open from mount; closing it ends the change.
function BaseIriDialog({
  onClose,
  ...props
}: Omit<BaseIriFormProps, "onCancel"> & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} className="app-dialog" onClose={onClose}>
      <BaseIriForm {...props} onCancel={() => dialog.current?.close()} />
    </dialog>
  );
}

type BaseIriFormProps = {
  dataset: Dataset;
  // The base IRI the folder has, when it is changed.
  current?: string;
  onSaved: (baseIri: string) => void;
  onCancel: () => void;
};

function BaseIriForm({ dataset, current, onSaved, onCancel }: BaseIriFormProps) {
  const { l10n } = useLocalization();
  return (
    <div className="app-new-model app-base-iri">
      <h2>
        <Localized id={current ? "base-iri-change" : "base-iri-set"} />
      </h2>
      <Localized id="base-iri-hint" elems={{ code: <code /> }}>
        <p className="app-hint" />
      </Localized>
      {current && (
        <p className="app-hint">
          <Localized id="base-iri-files-unchanged" />
        </p>
      )}
      <DatasetForm
        kind="folder"
        baseIri={current}
        onSubmit={async (dataGraph) => {
          const baseIri = new URL(readBaseIri(dataGraph));
          await dataset.saveBaseIri(baseIri);
          onSaved(baseIri.toString());
        }}
        // In the renderer's form, whose own strings don't have the app's.
        actions={
          <button type="button" className="st-button" onClick={onCancel}>
            {l10n.getString(current ? "cancel" : "choose-another-folder")}
          </button>
        }
      />
    </div>
  );
}

// A dataset on the start screen: a folder the browser keeps a connection to, or a stored endpoint.
type Recent = { kind: Dataset["kind"]; id: string; name: string; baseIri?: string };

type DatasetPickerProps = {
  folders: Promise<string[]>;
  onOpenFolder: (name?: string) => void;
  onOpenEndpoint: (connection: SparqlConnection) => void;
  error?: string;
};

function DatasetPicker({ folders, onOpenFolder, onOpenEndpoint, error }: DatasetPickerProps) {
  const [removed, setRemoved] = useState<string[]>([]);
  const [baseIris] = useState(rememberedBaseIris);
  const [connections] = useState(listConnections);
  const [connecting, setConnecting] = useState(false);
  const recent: Recent[] = [
    ...use(folders).map((name) => ({
      kind: "folder" as const,
      id: name,
      name,
      baseIri: baseIris[name],
    })),
    ...connections.map(({ id, name, baseIri }) => ({ kind: "sparql" as const, id, name, baseIri })),
  ].filter((dataset) => !removed.includes(datasetParam(dataset)));
  const [last, setLast] = useState(() => readParam("dataset"));
  const [removeError, setRemoveError] = useState<string>();

  const open = (dataset: Recent) => {
    if (dataset.kind === "folder") return onOpenFolder(dataset.id);
    const connection = findConnection(dataset.id);
    if (connection) onOpenEndpoint(connection);
  };

  // A folder's connection is forgotten, the folder on disk stays as it is; an endpoint's graphs stay
  // at the endpoint.
  const remove = async (dataset: Recent) => {
    setRemoveError(undefined);
    try {
      if (dataset.kind === "folder") await forgetFolder(dataset.id);
      else forgetConnection(dataset.id);
      setRemoved((removed) => [...removed, datasetParam(dataset)]);
      if (datasetParam(dataset) === last) {
        writeParams({});
        setLast(undefined);
      }
    } catch (error) {
      setRemoveError(String(error));
    }
  };

  return (
    <div className="app-start">
      <h1 className="app-start__title">
        <img src="/logo.svg" alt="" className="app-logo" /> Manager
      </h1>
      <p>
        <Localized id="start-intro" />
      </p>
      <div className="app-start__actions">
        <button
          type="button"
          className="st-button st-button--primary"
          disabled={!foldersSupported}
          onClick={() => onOpenFolder()}
        >
          <Localized id="open-folder" />
        </button>
        <button type="button" className="st-button" onClick={() => setConnecting(true)}>
          <Localized id="connect-sparql" />
        </button>
      </div>
      {!foldersSupported && (
        <p className="app-hint app-start__unsupported">
          <Localized id="start-unsupported" />
        </p>
      )}
      {recent.length > 0 && (
        <section className="app-start__recent">
          <h2>
            <Localized id="recent-datasets" />
          </h2>
          <ul>
            {recent.map((dataset) => (
              <li key={datasetParam(dataset)} className="app-start__recent-item">
                <button
                  type="button"
                  className="st-button app-start__open"
                  onClick={() => open(dataset)}
                >
                  <span className="app-start__name">
                    {dataset.kind === "sparql" ? <EndpointIcon /> : <FolderIcon />}
                    <strong>{dataset.name}</strong>
                    {datasetParam(dataset) === last && <Localized id="recent-last-opened" />}
                  </span>
                  {dataset.baseIri && (
                    <code className="app-start__base-iri">{dataset.baseIri}</code>
                  )}
                </button>
                <Localized
                  id="recent-remove"
                  vars={{ name: dataset.name, kind: dataset.kind }}
                  attrs={{ title: true, "aria-label": true }}
                >
                  <button
                    type="button"
                    className="app-start__remove"
                    onClick={() => remove(dataset)}
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                      <path d="M18 6l-12 12" />
                      <path d="M6 6l12 12" />
                    </svg>
                  </button>
                </Localized>
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && <p className="app-error">{error}</p>}
      {removeError && <p className="app-error">{removeError}</p>}
      {connecting && <SparqlDialog onSaved={onOpenEndpoint} onClose={() => setConnecting(false)} />}
    </div>
  );
}

const iconProps = {
  viewBox: "0 0 24 24",
  width: 16,
  height: 16,
  "aria-hidden": true,
  className: "app-start__icon",
} as const;

const FolderIcon = () => (
  <svg {...iconProps}>
    <path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2" />
  </svg>
);

const EndpointIcon = () => (
  <svg {...iconProps}>
    <path d="M12 6m-8 0a8 3 0 1 0 16 0a8 3 0 1 0 -16 0" />
    <path d="M4 6v6a8 3 0 0 0 16 0v-6" />
    <path d="M4 12v6a8 3 0 0 0 16 0v-6" />
  </svg>
);

type SparqlDialogProps = {
  // The connection that is changed; without one a new endpoint is connected.
  current?: SparqlConnection;
  onSaved: (connection: SparqlConnection) => void;
  onClose: () => void;
};

// Connecting an endpoint, or changing its connection. It is only saved once its graphs can be
// listed, so a wrong URL or a missing header shows here and not on the next page.
function SparqlDialog({ current, onSaved, onClose }: SparqlDialogProps) {
  const { l10n } = useLocalization();
  const dialog = useRef<HTMLDialogElement>(null);
  const [id] = useState(() => current?.id ?? crypto.randomUUID());

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="app-dialog app-dialog--form" onClose={onClose}>
      <h2>
        <Localized id={current ? "sparql-change" : "sparql-new"} />
      </h2>
      <DatasetForm
        kind="sparql"
        connection={current}
        onSubmit={async (dataGraph) => {
          const connection = readConnection(dataGraph, id);
          try {
            await listGraphs(connection);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            throw new Error(l10n.getString("sparql-connect-failed", { error: message }));
          }
          saveConnection(connection);
          onSaved(connection);
        }}
        // In the renderer's form, whose own strings don't have the app's.
        actions={
          <button type="button" className="st-button" onClick={() => dialog.current?.close()}>
            {l10n.getString("cancel")}
          </button>
        }
      />
    </dialog>
  );
}

// The chosen data model, by its graph name in the dataset.
type Selection = { file: NamedNode };

// The data models of a dataset, listed outside render: Workspace can render many times before it
// first commits, as the boundary above it retries, and React drops the state of every render that
// did not commit; a list started in useState would be started anew on each one. Listed again when
// the base IRI changed, or when asked to.
const modelLists = new WeakMap<Dataset, { baseIri: string; models: Promise<DatasetGraphs> }>();

function modelsOf(dataset: Dataset, { fresh = false } = {}) {
  const listed = modelLists.get(dataset);
  if (!fresh && listed?.baseIri === dataset.baseIri()) return listed.models;
  const models = listDatasetGraphs(dataset);
  modelLists.set(dataset, { baseIri: dataset.baseIri(), models });
  return models;
}

type WorkspaceProps = { dataset: Dataset; onClose: () => void; onEdit: () => void };

function Workspace({ dataset, onClose, onEdit }: WorkspaceProps) {
  const [modelsPromise, setModelsPromise] = useState(() => modelsOf(dataset));
  const [selection, setSelection] = useState<Selection | undefined>(() => {
    const path = readParam("file");
    return path ? { file: fileGraph(dataset, path) } : undefined;
  });
  // Bumped on every save, so the git panel looks at the files again.
  const [saves, setSaves] = useState(0);
  // The manager keeps the changes of a save that failed, but does not say why.
  const [saveError, setSaveError] = useState<unknown>();
  // Where the manager puts its search button: in the box of the logo.
  const [searchContainer, setSearchContainer] = useState<HTMLElement | null>(null);

  const select = (next?: Selection, options: { keepPage?: boolean; page?: string } = {}) => {
    writeParams({ dataset, file: next && fileLabel(next.file, dataset) }, options);
    // Back at the list: data models may have been added or declare another IRI by now.
    if (!next) {
      forgetSources(dataset);
      setModelsPromise(modelsOf(dataset, { fresh: true }));
    }
    setSelection(next);
  };

  return (
    <div className="app">
      <header className="app-bar">
        <div className="app-brand-box">
          <span className="app-brand" onClick={onClose}>
            <img src="/logo.svg" alt="" className="app-logo" />
            Manager
          </span>
          {/* The manager's search button and the app's settings button, side by side. */}
          <span className="app-bar-actions">
            <span ref={setSearchContainer} className="app-search" />
            <AppSettingsButton />
          </span>
        </div>
        <FilePath
          dataset={dataset}
          file={selection && fileLabel(selection.file, dataset)}
          onDataset={() => select()}
        />
        {dataset.repository && <GitPanel repository={dataset.repository} refresh={saves} />}
      </header>
      {saveError !== undefined && (
        <div className="app-save-error" role="alert">
          <p>
            {saveError instanceof SaveConflictError ? (
              <Localized id="save-conflict" vars={{ kind: dataset.kind }} />
            ) : (
              <Localized
                id="save-failed"
                vars={{ error: saveError instanceof Error ? saveError.message : String(saveError) }}
              />
            )}
          </p>
          <Localized id="save-error-dismiss" attrs={{ title: true, "aria-label": true }}>
            <button
              type="button"
              className="app-start__remove"
              onClick={() => setSaveError(undefined)}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M18 6l-12 12" />
                <path d="M6 6l12 12" />
              </svg>
            </button>
          </Localized>
        </div>
      )}
      {selection ? (
        <ErrorBoundary
          key={selection.file.value}
          fallback={(error) => (
            <div className="app-start">
              <p className="app-error">
                <Localized
                  id="open-failed"
                  vars={{ file: fileLabel(selection.file, dataset), error: String(error) }}
                />
              </p>
              <button type="button" className="st-button" onClick={() => select()}>
                <Localized id="show-dataset" />
              </button>
            </div>
          )}
        >
          <Suspense
            fallback={
              <div className="app-message">
                <Localized id="reading-dataset" />
              </div>
            }
          >
            <Manager
              dataset={dataset}
              onOpenGraph={(file, page) => select({ file }, { keepPage: false, page })}
              modelsPromise={modelsPromise}
              selection={selection}
              onSaved={(rolesChanged) => {
                setSaveError(undefined);
                setSaves((saves) => saves + 1);
                // A graph that has just become a data graph, or that now links one: the roles are
                // read from the files, so they are read again (graphRoles). In a transition, so the
                // manager keeps the page it is on while the dataset is listed. The open graph keeps
                // its source (sourceOf), and so the data model it already loaded.
                if (rolesChanged) {
                  startTransition(() => setModelsPromise(modelsOf(dataset, { fresh: true })));
                }
              }}
              onSaveFailed={setSaveError}
              searchContainer={searchContainer}
            />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <Suspense
          fallback={
            <div className="app-message">
              <Localized id="reading-dataset" />
            </div>
          }
        >
          <GraphPicker
            dataset={dataset}
            modelsPromise={modelsPromise}
            onSelect={select}
            onEdit={onEdit}
          />
        </Suspense>
      )}
    </div>
  );
}

// Where you are, as a path: the dataset's base IRI, then the data model in it. The base IRI leads
// back to the data models.
function FilePath({
  dataset,
  file,
  onDataset,
}: {
  dataset: Dataset;
  file?: string;
  onDataset: () => void;
}) {
  // A file outside the base IRI is labeled by its full IRI, which is not split up. A data model
  // is named without its .ttl: the file format is no part of where you are.
  const shown = file?.replace(/\.ttl$/i, "");
  const segments = !shown ? [] : shown.includes("://") ? [shown] : shown.split("/");
  // Its trailing slash is the path's first separator.
  const base = dataset.baseIri().replace(/\/$/, "");

  return (
    <Localized id="location" attrs={{ "aria-label": true }}>
      <nav className="app-path">
        <ol>
          <li>
            {file ? (
              <Localized
                id="location-dataset"
                vars={{ dataset: dataset.name }}
                attrs={{ title: true }}
              >
                <button type="button" className="app-path__segment" onClick={onDataset}>
                  {base}
                </button>
              </Localized>
            ) : (
              <span className="app-path__segment" aria-current="page">
                {base}
              </span>
            )}
          </li>
          {segments.map((segment, index) => (
            <li key={index}>
              {index === segments.length - 1 ? (
                // The data model itself: back to its start page from anywhere in it.
                <a className="app-path__segment" href="#/" aria-current="page">
                  {segment}
                </a>
              ) : (
                <span className="app-path__segment">{segment}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </Localized>
  );
}

// Makes the graph and gives it its rdf:type(s), unless it is already there: a graph that exists is
// left as it is, the way choosing it by name does. A graph with no type at all is not written yet:
// it is created on the first save.
async function createGraph(dataset: Dataset, file: NamedNode, types: NamedNode[]) {
  if (types.length === 0 || (await dataset.hasGraph(file))) return;
  const quads = types.map((type) => DataFactory.quad(file, rdf("type"), type, file));
  await dataset.saveGraph(file, [], quads, wellKnownPrefixes);
}

type GraphPickerProps = {
  dataset: Dataset;
  modelsPromise: Promise<DatasetGraphs>;
  onSelect: (selection: Selection) => void;
  onEdit: () => void;
};

function GraphPicker({ dataset, modelsPromise, onSelect, onEdit }: GraphPickerProps) {
  const graphs = use(modelsPromise);
  const newModel = useRef<HTMLDialogElement>(null);
  const { l10n } = useLocalization();

  return (
    <div className="app-start app-start--wide app-folder">
      {/* The dataset's settings: the base IRI names its data models, so only here, where they are
          listed. */}
      <section>
        <header className="app-folder__header">
          <h2>
            <Localized id="dataset-settings" />
          </h2>
          <button type="button" className="st-button st-button-small" onClick={onEdit}>
            <Localized id="dataset-settings-edit" />
          </button>
        </header>
        <div className="app-settings">
          <DatasetSettings
            kind={dataset.kind}
            connection={dataset.kind === "sparql" ? findConnection(dataset.id) : undefined}
            baseIri={dataset.baseIri()}
          />
        </div>
      </section>
      <section>
        <header className="app-folder__header">
          <h2>
            <Localized id="data-models" />
          </h2>
          <button
            type="button"
            className="st-button st-button-small"
            onClick={() => newModel.current?.showModal()}
          >
            <Localized id="new-model" />
          </button>
        </header>
        {graphs.models.length === 0 &&
        graphs.dataGraphs.length === 0 &&
        graphs.plain.length === 0 ? (
          <p>
            <Localized id="no-models" vars={{ kind: dataset.kind }} />
          </p>
        ) : (
          <FileBrowser dataset={dataset} graphs={graphs} onOpen={(file) => onSelect({ file })} />
        )}
      </section>
      <dialog ref={newModel} className="app-dialog">
        <div className="app-new-model app-new-graph">
          <h2>
            <Localized id="new-model" />
          </h2>
          <Localized
            id="new-model-hint"
            vars={{ iri: fileGraph(dataset, "model").value, kind: dataset.kind }}
            elems={{ code: <code /> }}
          >
            <p className="app-hint" />
          </Localized>
          <NewGraphForm
            kind={dataset.kind}
            onSubmit={async ({ file, types }) => {
              const graph = fileGraph(dataset, file);
              await createGraph(dataset, graph, types);
              newModel.current?.close();
              onSelect({ file: graph });
            }}
            // In the renderer's form, whose own strings don't have the app's.
            actions={
              <button type="button" className="st-button" onClick={() => newModel.current?.close()}>
                {l10n.getString("cancel")}
              </button>
            }
          />
        </div>
      </dialog>
    </div>
  );
}

// The source of each data model, kept outside render for the same reason as the lists: the manager
// starts loading again whenever it is handed another loadGraph. By the graph it reads and the IRI
// that graph declares, so listing the dataset again over an open graph keeps its source, while a
// graph that declares another IRI by now (a new one, after its first save) is another graph to read
// and gets a new source.
const sources = new WeakMap<Dataset, Map<string, DataModelSource>>();

function sourceOf(dataset: Dataset, model: DataModelFile, models: DataModelFile[]) {
  let byGraph = sources.get(dataset);
  if (!byGraph) sources.set(dataset, (byGraph = new Map()));
  const key = `${model.file.value} ${model.iri.value}`;
  let source = byGraph.get(key);
  if (!source) byGraph.set(key, (source = dataModelSource(dataset, model, models)));
  return source;
}

// Back at the dataset list, where the files may have changed underneath (a pull, say): the next
// graph opened is read again rather than from the source that read it before.
const forgetSources = (dataset: Dataset) => sources.delete(dataset);

type ManagerProps = {
  dataset: Dataset;
  // Opens another graph of the dataset, from a link in the manager, on one of its pages if given.
  onOpenGraph: (file: NamedNode, page?: string) => void;
  modelsPromise: Promise<DatasetGraphs>;
  selection: Selection;
  // `rolesChanged`: the save may have changed what the graphs of the dataset are to each other
  // (changesRoles), so their roles have to be read again.
  onSaved: (rolesChanged: boolean) => void;
  onSaveFailed: (error: unknown) => void;
  searchContainer: HTMLElement | null;
};

function Manager({
  dataset,
  onOpenGraph,
  modelsPromise,
  selection,
  onSaved,
  onSaveFailed,
  searchContainer,
}: ManagerProps) {
  const { languages } = useAppLanguage();
  const { models, dataGraphs, plain } = use(modelsPromise);
  // An existing file decides its own IRI; a new one is named after its file. A data graph opens
  // in the manager too, by the IRI it declares.
  const data = dataGraphs.find(({ file }) => file.equals(selection.file));
  const model = useMemo(
    () =>
      models.find(({ file }) => file.equals(selection.file)) ?? {
        file: selection.file,
        iri: data?.iri ?? selection.file,
        types: [],
        dataGraphs: [],
      },
    [models, data, selection],
  );
  const source = sourceOf(dataset, model, models);
  // A link to a graph of the dataset, by its name or the IRI it declares, opens it here, on the
  // manager's page given.
  const graphLink = useMemo<GraphLink>(
    () => (iri, page) => {
      const graph = [...models, ...dataGraphs].find(
        ({ file, iri: declared }) => file.value === iri || declared.value === iri,
      );
      if (!graph || graph.file.equals(model.file)) return undefined;
      return {
        href: `${paramsQuery({ dataset, file: fileLabel(graph.file, dataset) })}${page ? `#${page}` : ""}`,
        open: () => onOpenGraph(graph.file, page),
      };
    },
    [models, dataGraphs, model, dataset, onOpenGraph],
  );
  // Every graph of the dataset a link field may offer, named by the IRI it is linked by: a graph
  // that declares itself is named by that IRI, else by its own name (see listDatasetGraphs). The
  // graph being edited is not one to link to.
  const graphs = useMemo(() => {
    const found = new Map<string, GraphSuggestion>();
    for (const { iri, title } of [...models, ...dataGraphs, ...plain]) {
      if (!found.has(iri.value)) found.set(iri.value, { iri, label: title });
    }
    for (const iri of [model.iri, model.file]) found.delete(iri.value);
    return [...found.values()];
  }, [models, dataGraphs, plain, model]);
  // A graph a shapes graph names, or that names one, is a data graph whether it says so or not.
  const linkedGraphTypes = useMemo(() => (data ? [sh("DataGraph")] : []), [data]);
  // Its shapes graphs, by the IRI each declares. A graph that is a shapes graph as well as a data
  // graph is among them: its data is described by its own shapes (graphRoles).
  const shapesGraphIRIs = useMemo(
    () =>
      (data?.shapesGraphs ?? []).map(
        (file) => models.find((model) => model.file.equals(file))?.iri ?? file,
      ),
    [data, models],
  );

  return (
    <ShaclManager
      dataModelIRI={model.iri}
      linkedGraphTypes={linkedGraphTypes}
      shapesGraphIRIs={shapesGraphIRIs}
      graphLink={graphLink}
      graphs={graphs}
      searchContainer={searchContainer}
      corsProxyUrl={CORS_PROXY_URL}
      languages={languages}
      loadGraph={source.loadGraph}
      onSubmit={async (changes) => {
        try {
          await source.save(changes);
        } catch (error) {
          onSaveFailed(error);
          // The manager keeps the changes pending.
          throw error;
        }
        onSaved(changesRoles(changes));
      }}
    />
  );
}
