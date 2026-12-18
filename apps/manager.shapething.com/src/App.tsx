import { Localized, useLocalization } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { ShaclManager, type GraphLink, type GraphSuggestion } from "./manager/index.tsx";
import { owl, rdf, sh, wellKnownPrefixes } from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import { Suspense, use, useEffect, useMemo, useRef, useState } from "react";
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
  listProjectGraphs,
  projectParam,
  SaveConflictError,
  type DataModelFile,
  type ProjectGraphs,
  type DataModelSource,
  type Project,
} from "./project.ts";
import {
  findConnection,
  forgetConnection,
  listConnections,
  listGraphs,
  saveConnection,
  sparqlProject,
  type SparqlConnection,
} from "./sparql.ts";
import { CORS_PROXY_URL } from "./corsProxy.ts";
import { ErrorBoundary } from "./ErrorBoundary.tsx";
import { FileBrowser } from "./FileBrowser.tsx";
import { GitPanel } from "./GitPanel.tsx";
import { L10nProvider } from "./l10n/L10nProvider.tsx";
import { AppLanguageProvider, AppSettingsButton, useAppLanguage } from "./language.tsx";
import { ProjectForm, ProjectSettings, readBaseIri, readConnection } from "./ProjectForm.tsx";

// The project and data model are kept in the query string; the hash belongs to the manager.
const readParam = (name: string) => new URLSearchParams(location.search).get(name) ?? undefined;

// file is the path of the data model in the project, not its graph name, so it follows the base
// IRI.
const paramsQuery = (params: { project?: Project; file?: string }) => {
  const search = new URLSearchParams();
  if (params.project) search.set("project", projectParam(params.project));
  if (params.file) search.set("file", params.file);
  return search.size ? `?${search}` : "";
};

// The manager's page (the hash) is kept for the same file, as on a reload; another graph opens on
// its start page.
function writeParams(params: { project?: Project; file?: string }, { keepPage = true } = {}) {
  const hash = params.file && keepPage ? location.hash : "";
  history.replaceState(null, "", `${location.pathname}${paramsQuery(params)}${hash}`);
}

// project=folder:{name} or project=sparql:{id}.
const parseProjectParam = (value?: string) => {
  const match = value?.match(/^(folder|sparql):(.+)$/);
  return match ? { kind: match[1] as Project["kind"], id: match[2] } : undefined;
};

// Reopens the project of the last visit; a folder only when the browser still has permission for
// it.
const initialProject: Promise<Project | undefined> = (() => {
  const param = parseProjectParam(readParam("project"));
  if (param?.kind === "sparql") {
    const connection = findConnection(param.id);
    return Promise.resolve(connection && sparqlProject(connection));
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
  const [project, setProject] = useState<Project | undefined>(use(initialProject));
  // The folders the browser keeps a connection to. Read again each time the start screen shows: a
  // folder opened since is one of them now.
  const [folders, setFolders] = useState(initialFolders);
  const [error, setError] = useState<string>();
  // The base IRI the project sets, kept here so the workspace starts over when it changes.
  const [baseIri, setBaseIri] = useState(() => project?.configuredBaseIri());
  // Bumped when an endpoint's connection changes, which starts the workspace over too.
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);

  // For the recent folders on the start screen.
  useEffect(() => {
    if (project?.kind === "folder" && baseIri) rememberBaseIri(project.id, baseIri);
  }, [project, baseIri]);

  const show = (opened: Project) => {
    writeParams({ project: opened });
    setProject(opened);
    setBaseIri(opened.configuredBaseIri());
    setEditing(false);
  };

  const openFolderProject = async (name?: string) => {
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
    setProject(undefined);
    setBaseIri(undefined);
    setEditing(false);
  };

  if (!project) {
    return (
      <ProjectPicker
        folders={folders}
        onOpenFolder={openFolderProject}
        onOpenEndpoint={(connection) => show(sparqlProject(connection))}
        error={error}
      />
    );
  }

  const onSaved = (saved: string) => {
    // The files are other graphs now, a chosen one is chosen again.
    writeParams({ project });
    setBaseIri(saved);
    setEditing(false);
  };

  // Asked for once per folder, on a page of its own: after that it is in the folder's .config, and
  // changed in a dialog over the folder. An endpoint is given its base IRI when it is connected.
  if (!baseIri) {
    return (
      <div className="app-start">
        <h1 className="app-start__title">
          <img src="/logo.svg" alt="" className="app-logo" /> {project.name}
        </h1>
        <BaseIriForm project={project} onSaved={onSaved} onCancel={close} />
      </div>
    );
  }

  return (
    <>
      <Workspace
        key={`${projectParam(project)} ${baseIri} ${revision}`}
        project={project}
        onClose={close}
        onEdit={() => setEditing(true)}
      />
      {editing &&
        (project.kind === "sparql" ? (
          <SparqlDialog
            current={findConnection(project.id)}
            onSaved={(saved) => {
              writeParams({ project });
              setProject(sparqlProject(saved));
              setBaseIri(saved.baseIri);
              setRevision((revision) => revision + 1);
              setEditing(false);
            }}
            onClose={() => setEditing(false)}
          />
        ) : (
          <BaseIriDialog
            project={project}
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
  project: Project;
  // The base IRI the folder has, when it is changed.
  current?: string;
  onSaved: (baseIri: string) => void;
  onCancel: () => void;
};

function BaseIriForm({ project, current, onSaved, onCancel }: BaseIriFormProps) {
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
      <ProjectForm
        kind="folder"
        baseIri={current}
        onSubmit={async (dataGraph) => {
          const baseIri = new URL(readBaseIri(dataGraph));
          await project.saveBaseIri(baseIri);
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

// A project on the start screen: a folder the browser keeps a connection to, or a stored endpoint.
type Recent = { kind: Project["kind"]; id: string; name: string; baseIri?: string };

type ProjectPickerProps = {
  folders: Promise<string[]>;
  onOpenFolder: (name?: string) => void;
  onOpenEndpoint: (connection: SparqlConnection) => void;
  error?: string;
};

function ProjectPicker({ folders, onOpenFolder, onOpenEndpoint, error }: ProjectPickerProps) {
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
  ].filter((project) => !removed.includes(projectParam(project)));
  const [last, setLast] = useState(() => readParam("project"));
  const [removeError, setRemoveError] = useState<string>();

  const open = (project: Recent) => {
    if (project.kind === "folder") return onOpenFolder(project.id);
    const connection = findConnection(project.id);
    if (connection) onOpenEndpoint(connection);
  };

  // A folder's connection is forgotten, the folder on disk stays as it is; an endpoint's graphs stay
  // at the endpoint.
  const remove = async (project: Recent) => {
    setRemoveError(undefined);
    try {
      if (project.kind === "folder") await forgetFolder(project.id);
      else forgetConnection(project.id);
      setRemoved((removed) => [...removed, projectParam(project)]);
      if (projectParam(project) === last) {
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
            <Localized id="recent-projects" />
          </h2>
          <ul>
            {recent.map((project) => (
              <li key={projectParam(project)} className="app-start__recent-item">
                <button
                  type="button"
                  className="st-button app-start__open"
                  onClick={() => open(project)}
                >
                  <span className="app-start__name">
                    {project.kind === "sparql" ? <EndpointIcon /> : <FolderIcon />}
                    <strong>{project.name}</strong>
                    {projectParam(project) === last && <Localized id="recent-last-opened" />}
                  </span>
                  {project.baseIri && (
                    <code className="app-start__base-iri">{project.baseIri}</code>
                  )}
                </button>
                <Localized
                  id="recent-remove"
                  vars={{ name: project.name, kind: project.kind }}
                  attrs={{ title: true, "aria-label": true }}
                >
                  <button
                    type="button"
                    className="app-start__remove"
                    onClick={() => remove(project)}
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
      <ProjectForm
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

// The chosen data model, by its graph name in the project.
type Selection = { file: NamedNode };

// The data models of a project, listed outside render: Workspace can render many times before it
// first commits, as the boundary above it retries, and React drops the state of every render that
// did not commit; a list started in useState would be started anew on each one. Listed again when
// the base IRI changed, or when asked to.
const modelLists = new WeakMap<Project, { baseIri: string; models: Promise<ProjectGraphs> }>();

function modelsOf(project: Project, { fresh = false } = {}) {
  const listed = modelLists.get(project);
  if (!fresh && listed?.baseIri === project.baseIri()) return listed.models;
  const models = listProjectGraphs(project);
  modelLists.set(project, { baseIri: project.baseIri(), models });
  return models;
}

type WorkspaceProps = { project: Project; onClose: () => void; onEdit: () => void };

function Workspace({ project, onClose, onEdit }: WorkspaceProps) {
  const [modelsPromise, setModelsPromise] = useState(() => modelsOf(project));
  const [selection, setSelection] = useState<Selection | undefined>(() => {
    const path = readParam("file");
    return path ? { file: fileGraph(project, path) } : undefined;
  });
  // Bumped on every save, so the git panel looks at the files again.
  const [saves, setSaves] = useState(0);
  // The manager keeps the changes of a save that failed, but does not say why.
  const [saveError, setSaveError] = useState<unknown>();
  // Where the manager puts its search button: in the box of the logo.
  const [searchContainer, setSearchContainer] = useState<HTMLElement | null>(null);

  const select = (next?: Selection, { keepPage = true } = {}) => {
    writeParams({ project, file: next && fileLabel(next.file, project) }, { keepPage });
    // Back at the list: data models may have been added or declare another IRI by now.
    if (!next) setModelsPromise(modelsOf(project, { fresh: true }));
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
          project={project}
          file={selection && fileLabel(selection.file, project)}
          onProject={() => select()}
        />
        {project.repository && <GitPanel repository={project.repository} refresh={saves} />}
      </header>
      {saveError !== undefined && (
        <div className="app-save-error" role="alert">
          <p>
            {saveError instanceof SaveConflictError ? (
              <Localized id="save-conflict" vars={{ kind: project.kind }} />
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
                  vars={{ file: fileLabel(selection.file, project), error: String(error) }}
                />
              </p>
              <button type="button" className="st-button" onClick={() => select()}>
                <Localized id="choose-another-model" />
              </button>
            </div>
          )}
        >
          <Suspense
            fallback={
              <div className="app-message">
                <Localized id="reading-project" />
              </div>
            }
          >
            <Manager
              project={project}
              onOpenGraph={(file) => select({ file }, { keepPage: false })}
              modelsPromise={modelsPromise}
              selection={selection}
              onSaved={() => {
                setSaveError(undefined);
                setSaves((saves) => saves + 1);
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
              <Localized id="reading-project" />
            </div>
          }
        >
          <GraphPicker
            project={project}
            modelsPromise={modelsPromise}
            onSelect={select}
            onEdit={onEdit}
          />
        </Suspense>
      )}
    </div>
  );
}

// Where you are, as a path: the project's base IRI, then the data model in it. The base IRI leads
// back to the data models.
function FilePath({
  project,
  file,
  onProject,
}: {
  project: Project;
  file?: string;
  onProject: () => void;
}) {
  // A file outside the base IRI is labeled by its full IRI, which is not split up. A data model
  // is named without its .ttl: the file format is no part of where you are.
  const shown = file?.replace(/\.ttl$/i, "");
  const segments = !shown ? [] : shown.includes("://") ? [shown] : shown.split("/");
  // Its trailing slash is the path's first separator.
  const base = project.baseIri().replace(/\/$/, "");

  return (
    <Localized id="location" attrs={{ "aria-label": true }}>
      <nav className="app-path">
        <ol>
          <li>
            {file ? (
              <Localized
                id="location-project"
                vars={{ project: project.name }}
                attrs={{ title: true }}
              >
                <button type="button" className="app-path__segment" onClick={onProject}>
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

// What a new graph can hold, and the rdf:type(s) it is created with (SHACL 1.2): a data graph, a
// data model that is knowledge (an owl:Ontology) and/or shapes (a sh:ShapesGraph), or nothing at
// all (an untyped graph, as before).
type GraphKind = {
  // The option's radio value, and its message id: new-model-{id}.
  id: "data" | "data-model" | "knowledge" | "shapes" | "empty";
  // The types the graph declares itself with, as its own IRI's rdf:type.
  types: NamedNode[];
};

const GRAPH_KINDS: GraphKind[] = [
  { id: "data", types: [sh("DataGraph")] },
  { id: "data-model", types: [owl("Ontology"), sh("ShapesGraph")] },
  { id: "knowledge", types: [owl("Ontology")] },
  { id: "shapes", types: [sh("ShapesGraph")] },
  { id: "empty", types: [] },
];

// Makes the graph and gives it its kind, unless it is already there: a graph that exists is left as
// it is, the way choosing it by name does. A graph with no kind is not written yet: it is created
// on the first save, as it was before.
async function createGraph(project: Project, file: NamedNode, kind: GraphKind) {
  if (kind.types.length === 0 || (await project.hasGraph(file))) return;
  const quads = kind.types.map((type) => DataFactory.quad(file, rdf("type"), type, file));
  await project.saveGraph(file, [], quads, wellKnownPrefixes);
}

type GraphPickerProps = {
  project: Project;
  modelsPromise: Promise<ProjectGraphs>;
  onSelect: (selection: Selection) => void;
  onEdit: () => void;
};

function GraphPicker({ project, modelsPromise, onSelect, onEdit }: GraphPickerProps) {
  const graphs = use(modelsPromise);
  const newModel = useRef<HTMLDialogElement>(null);

  return (
    <div className="app-start app-start--wide app-folder">
      {/* The project's settings: the base IRI names its data models, so only here, where they are
          listed. */}
      <section>
        <header className="app-folder__header">
          <h2>
            <Localized id="project-settings" />
          </h2>
          <button type="button" className="st-button st-button-small" onClick={onEdit}>
            <Localized id="project-settings-edit" />
          </button>
        </header>
        <div className="app-settings">
          <ProjectSettings
            kind={project.kind}
            connection={project.kind === "sparql" ? findConnection(project.id) : undefined}
            baseIri={project.baseIri()}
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
            <Localized id="no-models" vars={{ kind: project.kind }} />
          </p>
        ) : (
          <FileBrowser project={project} graphs={graphs} onOpen={(file) => onSelect({ file })} />
        )}
      </section>
      <dialog ref={newModel} className="app-dialog">
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const file = fileGraph(project, data.get("name") as string);
            const kind = GRAPH_KINDS.find(({ id }) => id === data.get("kind")) ?? GRAPH_KINDS[0]!;
            await createGraph(project, file, kind);
            newModel.current?.close();
            onSelect({ file });
          }}
        >
          <h2>
            <Localized id="new-model" />
          </h2>
          <Localized
            id="new-model-hint"
            vars={{ iri: fileGraph(project, "model").value, kind: project.kind }}
            elems={{ code: <code /> }}
          >
            <p className="app-hint" />
          </Localized>
          <label>
            <Localized id="new-model-file" vars={{ kind: project.kind }} />
            <input
              name="name"
              className="st-input"
              required
              autoFocus
              pattern="[\w.\/\-]+"
              placeholder={`model${project.extension}`}
            />
          </label>
          <fieldset className="app-new-model-kinds">
            <legend>
              <Localized id="new-model-kind" />
            </legend>
            {GRAPH_KINDS.map((kind) => (
              <label key={kind.id} className="app-new-model-kind">
                <input
                  type="radio"
                  name="kind"
                  value={kind.id}
                  defaultChecked={kind.id === "data-model"}
                />
                <Localized id={`new-model-${kind.id}`} />
              </label>
            ))}
          </fieldset>
          <div className="app-dialog__actions">
            <button type="button" className="st-button" onClick={() => newModel.current?.close()}>
              <Localized id="cancel" />
            </button>
            <button type="submit" className="st-button st-button--primary">
              <Localized id="create" />
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

// The source of each data model, kept outside render for the same reason as the lists: the manager
// starts loading again whenever it is handed another loadGraph. By the list it was made from,
// which is made anew when the project is listed again.
const sources = new WeakMap<DataModelFile[], Map<string, DataModelSource>>();

function sourceOf(project: Project, model: DataModelFile, models: DataModelFile[]) {
  let byFile = sources.get(models);
  if (!byFile) sources.set(models, (byFile = new Map()));
  let source = byFile.get(model.file.value);
  if (!source) byFile.set(model.file.value, (source = dataModelSource(project, model, models)));
  return source;
}

type ManagerProps = {
  project: Project;
  // Opens another graph of the project, from a link in the manager.
  onOpenGraph: (file: NamedNode) => void;
  modelsPromise: Promise<ProjectGraphs>;
  selection: Selection;
  onSaved: () => void;
  onSaveFailed: (error: unknown) => void;
  searchContainer: HTMLElement | null;
};

function Manager({
  project,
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
        dataGraphs: [],
      },
    [models, data, selection],
  );
  const source = sourceOf(project, model, models);
  // A link to a graph of the project, by its name or the IRI it declares, opens it here.
  const graphLink = useMemo<GraphLink>(
    () => (iri) => {
      const graph = [...models, ...dataGraphs].find(
        ({ file, iri: declared }) => file.value === iri || declared.value === iri,
      );
      if (!graph || graph.file.equals(model.file)) return undefined;
      return {
        href: paramsQuery({ project, file: fileLabel(graph.file, project) }),
        open: () => onOpenGraph(graph.file),
      };
    },
    [models, dataGraphs, model, project, onOpenGraph],
  );
  // Every graph of the project a link field may offer, named by the IRI it is linked by: a graph
  // that declares itself is named by that IRI, else by its own name (see listProjectGraphs). The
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
  // Its shapes graphs, by the IRI each declares.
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
        onSaved();
      }}
    />
  );
}
