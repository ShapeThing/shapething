import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { LocalStore } from "@shapething/localstore";
import { ShaclManager } from "@shapething/shacl-manager";
import type { BCP47 } from "@shapething/shacl-renderer";
import { Suspense, use, useMemo, useState } from "react";
import {
  configuredBaseIri,
  dataModelSource,
  fileGraph,
  fileLabel,
  listDataModels,
  openFolder,
  type DataModelFile,
  type Folder,
} from "./folder.ts";
import { ErrorBoundary } from "./ErrorBoundary.tsx";
import { FileBrowser } from "./FileBrowser.tsx";
import { GitPanel } from "./GitPanel.tsx";
import { L10nProvider } from "./l10n/L10nProvider.tsx";

// The folder and data model are kept in the query string; the hash belongs to the manager.
const readParam = (name: string) => new URLSearchParams(location.search).get(name) ?? undefined;

// file is the path of the file in the folder, not its graph name, so it follows the base IRI.
function writeParams(params: { folder?: string; file?: string }) {
  const search = new URLSearchParams();
  if (params.folder) search.set("folder", params.folder);
  if (params.file) search.set("file", params.file);
  const query = search.size ? `?${search}` : "";
  history.replaceState(null, "", `${location.pathname}${query}${params.file ? location.hash : ""}`);
}

const supported = typeof globalThis.showDirectoryPicker === "function";

// Reopens the folder of the last visit, when the browser still has permission for it.
const initialFolder = (() => {
  const name = readParam("folder");
  return name && supported
    ? openFolder(name, { interactive: false }).catch(() => undefined)
    : Promise.resolve(undefined);
})();

// The browser's languages, as the manager takes them by default.
const languages = navigator.languages as BCP47[];

// The outer boundary only while the interface's bundles load, which the built-in ones do at once.
export function App() {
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

// The folders the browser keeps a connection to. Read again each time the start screen shows: a
// folder opened since is one of them now.
const listMounts = (): Promise<string[]> =>
  supported ? LocalStore.listMounts().catch(() => []) : Promise.resolve([]);

// Made once, outside render: Shell suspends on it before it first commits, and React drops the state
// of a render that never committed, so a promise made in useState would be made anew on every retry.
const initialMounts = listMounts();

function Shell() {
  const [folder, setFolder] = useState<Folder | undefined>(use(initialFolder));
  const [mounts, setMounts] = useState(initialMounts);
  const [error, setError] = useState<string>();
  // The base IRI from the folder's .config, kept here so the workspace starts over when it changes.
  const [baseIri, setBaseIri] = useState(() => folder && configuredBaseIri(folder));
  const [editingBaseIri, setEditingBaseIri] = useState(false);

  const open = async (name?: string) => {
    setError(undefined);
    const opened = await openFolder(name, { interactive: true }).catch((error: unknown) => {
      setError(String(error));
      return undefined;
    });
    if (!opened) return;
    writeParams({ folder: opened.name });
    setFolder(opened);
    setBaseIri(configuredBaseIri(opened));
    setEditingBaseIri(false);
  };

  const close = () => {
    setMounts(listMounts());
    writeParams({});
    setFolder(undefined);
    setBaseIri(undefined);
    setEditingBaseIri(false);
  };

  if (!folder) return <FolderPicker mounts={mounts} onOpen={open} error={error} />;

  // Asked for once per folder: after that it is in the folder's .config.
  if (!baseIri || editingBaseIri) {
    return (
      <BaseIriForm
        folder={folder}
        current={baseIri}
        onSaved={(saved) => {
          // The files are other graphs now, a chosen one is chosen again.
          writeParams({ folder: folder.name });
          setBaseIri(saved);
          setEditingBaseIri(false);
        }}
        onCancel={baseIri ? () => setEditingBaseIri(false) : close}
      />
    );
  }

  return (
    <Workspace
      key={`${folder.name} ${baseIri}`}
      folder={folder}
      onClose={close}
      onEditBaseIri={() => setEditingBaseIri(true)}
    />
  );
}

const endsOnSlashOrHash = /[/#]$/;

type BaseIriFormProps = {
  folder: Folder;
  // The base IRI the folder has, when it is changed.
  current?: string;
  onSaved: (baseIri: string) => void;
  onCancel: () => void;
};

function BaseIriForm({ folder, current, onSaved, onCancel }: BaseIriFormProps) {
  const [value, setValue] = useState(current ?? "");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const valid = URL.canParse(value) && endsOnSlashOrHash.test(value);

  return (
    <div className="app-start">
      <h1 className="app-start__title">
        <img src="/logo.svg" alt="" className="app-logo" /> {folder.name}
      </h1>
      <form
        className="app-new-model app-base-iri"
        onSubmit={async (event) => {
          event.preventDefault();
          setError(undefined);
          setSaving(true);
          try {
            const baseUri = new URL(value);
            await folder.store.saveBaseUri(baseUri);
            onSaved(baseUri.toString());
          } catch (error) {
            setError(String(error));
          } finally {
            setSaving(false);
          }
        }}
      >
        <h2>
          <Localized id={current ? "base-iri-change" : "base-iri-set"} />
        </h2>
        <Localized id="base-iri-hint" elems={{ code: <code /> }}>
          <p className="app-hint" />
        </Localized>
        <label htmlFor="base-iri">
          <Localized id="base-iri" />
        </label>
        <Localized id="base-iri-input" attrs={{ title: true }}>
          <input
            id="base-iri"
            className="st-input"
            type="url"
            required
            autoFocus
            pattern=".*[/#]"
            placeholder="https://example.com/def/"
            value={value}
            onChange={(event) => setValue(event.currentTarget.value)}
          />
        </Localized>
        {valid ? (
          <Localized
            id="base-iri-example"
            vars={{ iri: `${new URL(value).toString()}model` }}
            elems={{ code: <code /> }}
          >
            <p className="app-hint" />
          </Localized>
        ) : (
          value && (
            <p className="app-hint">
              <Localized id="base-iri-invalid" />
            </p>
          )
        )}
        {current && (
          <p className="app-hint">
            <Localized id="base-iri-files-unchanged" />
          </p>
        )}
        <div className="app-base-iri__actions">
          <button type="submit" className="st-button st-button--primary" disabled={saving}>
            <Localized id="save" />
          </button>
          <button type="button" className="st-button" onClick={onCancel}>
            <Localized id={current ? "cancel" : "choose-another-folder"} />
          </button>
        </div>
        {error && <p className="app-error">{error}</p>}
      </form>
    </div>
  );
}

type FolderPickerProps = {
  mounts: Promise<string[]>;
  onOpen: (name?: string) => void;
  error?: string;
};

function FolderPicker({ mounts: listed, onOpen, error }: FolderPickerProps) {
  const [removed, setRemoved] = useState<string[]>([]);
  const mounts = use(listed).filter((mount) => !removed.includes(mount));
  const [last, setLast] = useState(() => readParam("folder"));
  const [removeError, setRemoveError] = useState<string>();

  // Only the connection is forgotten, the folder on disk stays as it is.
  const remove = async (name: string) => {
    setRemoveError(undefined);
    try {
      await LocalStore.removeMount(name);
      setRemoved((removed) => [...removed, name]);
      if (name === last) {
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
        <img src="/logo.svg" alt="" className="app-logo" /> SHACL Manager
      </h1>
      <p>
        <Localized id="start-intro" />
      </p>
      {!supported ? (
        <p className="app-error">
          <Localized id="start-unsupported" />
        </p>
      ) : (
        <>
          <button type="button" className="st-button st-button--primary" onClick={() => onOpen()}>
            <Localized id="open-folder" />
          </button>
          {mounts.length > 0 && (
            <section className="app-start__recent">
              <h2>
                <Localized id="recent-folders" />
              </h2>
              <ul>
                {mounts.map((name) => (
                  <li key={name} className="app-start__recent-item">
                    <button type="button" className="st-button" onClick={() => onOpen(name)}>
                      {name}
                      {name === last && (
                        <>
                          {" "}
                          <Localized id="recent-last-opened" />
                        </>
                      )}
                    </button>
                    <Localized
                      id="recent-remove"
                      vars={{ name }}
                      attrs={{ title: true, "aria-label": true }}
                    >
                      <button
                        type="button"
                        className="st-button app-start__remove"
                        onClick={() => remove(name)}
                      >
                        Remove
                      </button>
                    </Localized>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {error && <p className="app-error">{error}</p>}
      {removeError && <p className="app-error">{removeError}</p>}
    </div>
  );
}

// The chosen file, by its graph name in the folder.
type Selection = { file: NamedNode };

type WorkspaceProps = { folder: Folder; onClose: () => void; onEditBaseIri: () => void };

function Workspace({ folder, onClose, onEditBaseIri }: WorkspaceProps) {
  const [modelsPromise, setModelsPromise] = useState(() => listDataModels(folder));
  const [selection, setSelection] = useState<Selection | undefined>(() => {
    const path = readParam("file");
    return path ? { file: fileGraph(folder, path) } : undefined;
  });
  // Bumped on every save, so the git panel looks at the files again.
  const [saves, setSaves] = useState(0);

  const select = (next?: Selection) => {
    writeParams({
      folder: folder.name,
      file: next && fileLabel(next.file, folder),
    });
    // Back at the list: files may have been added or declare another IRI by now.
    if (!next) setModelsPromise(listDataModels(folder));
    setSelection(next);
  };

  return (
    <div className="app">
      <header className="app-bar">
        <span className="app-brand" onClick={onClose}>
          <img src="/logo.svg" alt="" className="app-logo" />
          SHACL manager
        </span>
        <FilePath
          folder={folder}
          file={selection && fileLabel(selection.file, folder)}
          onFolder={() => select()}
          onSettings={onEditBaseIri}
        />
        {folder.repository && <GitPanel repository={folder.repository} refresh={saves} />}
        <button type="button" className="st-button" onClick={onClose}>
          <Localized id="close-folder" />
        </button>
      </header>
      {selection ? (
        <ErrorBoundary
          key={selection.file.value}
          fallback={(error) => (
            <div className="app-start">
              <p className="app-error">
                <Localized
                  id="open-failed"
                  vars={{ file: fileLabel(selection.file, folder), error: String(error) }}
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
                <Localized id="reading-folder" />
              </div>
            }
          >
            <Manager
              folder={folder}
              modelsPromise={modelsPromise}
              selection={selection}
              onSaved={() => setSaves((saves) => saves + 1)}
            />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <Suspense
          fallback={
            <div className="app-message">
              <Localized id="reading-folder" />
            </div>
          }
        >
          <GraphPicker folder={folder} modelsPromise={modelsPromise} onSelect={select} />
        </Suspense>
      )}
    </div>
  );
}

// Where you are, as a path: the folder's base IRI, then the file in it. The base IRI leads back to
// the files, the cog behind it to the folder's settings.
function FilePath({
  folder,
  file,
  onFolder,
  onSettings,
}: {
  folder: Folder;
  file?: string;
  onFolder: () => void;
  onSettings: () => void;
}) {
  // A file outside the base IRI is labeled by its full IRI, which is not split up.
  const segments = !file ? [] : file.includes("://") ? [file] : file.split("/");
  // Its trailing slash is the path's first separator.
  const base = folder.store.getBaseUri().toString().replace(/\/$/, "");

  return (
    <Localized id="location" attrs={{ "aria-label": true }}>
      <nav className="app-path">
        <ol>
          <li>
            {file ? (
              <Localized
                id="location-folder"
                vars={{ folder: folder.name }}
                attrs={{ title: true }}
              >
                <button type="button" className="app-path__segment" onClick={onFolder}>
                  {base}
                </button>
              </Localized>
            ) : (
              <span className="app-path__segment" title={folder.name} aria-current="page">
                {base}
              </span>
            )}
            <Localized id="folder-settings" attrs={{ title: true, "aria-label": true }}>
              <button type="button" className="app-path__settings" onClick={onSettings}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065z" />
                  <path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" />
                </svg>
              </button>
            </Localized>
          </li>
          {segments.map((segment, index) => (
            <li key={index}>
              <span
                className="app-path__segment"
                aria-current={index === segments.length - 1 ? "page" : undefined}
              >
                {segment}
              </span>
            </li>
          ))}
        </ol>
      </nav>
    </Localized>
  );
}

type GraphPickerProps = {
  folder: Folder;
  modelsPromise: Promise<DataModelFile[]>;
  onSelect: (selection: Selection) => void;
};

function GraphPicker({ folder, modelsPromise, onSelect }: GraphPickerProps) {
  const models = use(modelsPromise);

  return (
    <div className="app-start app-start--wide">
      <h2>
        <Localized id="choose-model" />
      </h2>
      {models.length === 0 ? (
        <p>
          <Localized id="no-ttl-files" />
        </p>
      ) : (
        <FileBrowser folder={folder} models={models} onOpen={(file) => onSelect({ file })} />
      )}
      <details className="app-new-model-toggle" open={models.length === 0}>
        <summary>
          <Localized id="new-model" />
        </summary>
        <form
          className="app-new-model"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            onSelect({ file: fileGraph(folder, data.get("name") as string) });
          }}
        >
          <Localized
            id="new-model-hint"
            vars={{ iri: fileGraph(folder, "model.ttl").value }}
            elems={{ code: <code /> }}
          >
            <p className="app-hint" />
          </Localized>
          <label htmlFor="new-model">
            <Localized id="new-model-file" />
          </label>
          <input
            id="new-model"
            name="name"
            className="st-input"
            required
            pattern="[\w.\/\-]+"
            placeholder="model.ttl"
          />
          <button type="submit" className="st-button st-button--primary">
            <Localized id="create" />
          </button>
        </form>
      </details>
    </div>
  );
}

type ManagerProps = {
  folder: Folder;
  modelsPromise: Promise<DataModelFile[]>;
  selection: Selection;
  onSaved: () => void;
};

function Manager({ folder, modelsPromise, selection, onSaved }: ManagerProps) {
  const models = use(modelsPromise);
  // An existing file decides its own IRI; a new one is named after its file.
  const model = useMemo(
    () =>
      models.find(({ file }) => file.equals(selection.file)) ?? {
        file: selection.file,
        iri: selection.file,
      },
    [models, selection],
  );
  const source = useMemo(() => dataModelSource(folder, model, models), [folder, model, models]);

  return (
    <ShaclManager
      dataModelIRI={model.iri}
      loadGraph={source.loadGraph}
      onSubmit={async (changes) => {
        await source.save(changes);
        onSaved();
      }}
    />
  );
}
