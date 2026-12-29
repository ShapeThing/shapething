import { Localized, useLocalization } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import {
  ActionsMenu,
  ask,
  changesRoles,
  Dialog,
  DialogFormActions,
  Questions,
  ShaclManager,
  type GraphSuggestion,
  type ShaclManagerHandle,
} from "./manager/index.tsx";
import { ModalPresence, rdf, sh, wellKnownPrefixes, type BCP47 } from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import {
  startTransition,
  Suspense,
  use,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import {
  foldersSupported,
  forgetFolder,
  listFolders,
  openFolder,
  rememberFolder,
  rememberedFolders,
} from "./folder.ts";
import { AppSearch, searchedDataset } from "./AppSearch.tsx";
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
import { graphLinkOf, runQueryOf } from "./datasetQuery.ts";
import { paramsQuery, views, type Params, type View } from "./params.ts";
import { QueryPage } from "./QueryPage.tsx";
import { forgetSuggestions, termSuggestions } from "./termSuggestions.ts";
import { exampleDataset } from "./example.ts";
import { CORS_PROXY_URL } from "./corsProxy.ts";
import { DatasetMetadata, DatasetMetadataDialog } from "./DatasetMetadata.tsx";
import { downloadDataset } from "./download.ts";
import { DependencyPage } from "./DependencyPage.tsx";
import { ErrorBoundary } from "./ErrorBoundary.tsx";
import { saveFavorites } from "./favorites.ts";
import { FileBrowser } from "./FileBrowser.tsx";
import { GraphSwitcher } from "./GraphSwitcher.tsx";
import { GitPanel } from "./GitPanel.tsx";
import { AppHelpButton } from "./HelpButton.tsx";
import { StartHero } from "./StartHero.tsx";
import { L10nProvider } from "./l10n/L10nProvider.tsx";
import {
  AppLanguageProvider,
  AppSettingsButton,
  FooterLanguageButton,
  useAppLanguage,
} from "./language.tsx";
import { openGraphSearch } from "./manager/hierarchy/urlFilter.ts";
import { NewGraphForm } from "./NewGraphForm.tsx";
import {
  DatasetForm,
  DatasetSettings,
  readConnection,
  readFolder,
  suggestBaseIri,
} from "./DatasetForm.tsx";

// The dataset and data model are kept in the query string; the hash belongs to the manager.
const readParam = (name: string) => new URLSearchParams(location.search).get(name) ?? undefined;

// Each dataset and graph opened is an entry in the browser's history, so Back returns from it (Shell
// and Workspace follow popstate); `replace` is for a change to the page already open. A graph opens
// on its start page, or on the page it is opened at.
function writeParams(
  params: Params,
  { page, replace = false }: { page?: string; replace?: boolean } = {},
) {
  const url = `${location.pathname}${paramsQuery(params)}${params.file && page ? `#${page}` : ""}`;
  if (replace) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
}

// dataset=folder:{name}, dataset=sparql:{id} or dataset=example.
const parseDatasetParam = (value?: string) => {
  const match = value?.match(/^(folder|sparql):(.+)$/);
  return match ? { kind: match[1] as Dataset["kind"], id: match[2] } : undefined;
};

// The datasets opened since the page loaded, by their parameter: Back and Forward show them at once.
const openedDatasets = new Map<string, Dataset>();

// The dataset the URL names, opened again: that of the last visit, or one from before a reload. A
// folder only when the browser still has permission for it.
async function datasetFromUrl(): Promise<Dataset | undefined> {
  const value = readParam("dataset");
  if (value === "example") return exampleDataset();
  const param = parseDatasetParam(value);
  if (param?.kind === "sparql") {
    const connection = findConnection(param.id);
    return connection && sparqlDataset(connection);
  }
  return param && foldersSupported
    ? openFolder(param.id, { interactive: false }).catch(() => undefined)
    : undefined;
}

const initialDataset = datasetFromUrl();

// The app's chrome and the manager both take the interface language from here: the browser's,
// or the one chosen in the settings dialog (see language.tsx).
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
        <Footer />
        <Questions />
      </L10nProvider>
    </Suspense>
  );
}

// Where the app comes from, under every page. In a tab of their own: a graph can have changes that
// are not saved yet.
function Footer() {
  return (
    <footer className="app-footer">
      <p>
        <Localized id="footer-license" />
      </p>
      <nav>
        <a href="https://shapething.com" target="_blank" rel="noreferrer">
          <Localized id="footer-about" />
        </a>
        <a href="https://github.com/ShapeThing/shapething" target="_blank" rel="noreferrer">
          <Localized id="footer-source" />
        </a>
        <a href="https://github.com/ShapeThing/shapething/issues" target="_blank" rel="noreferrer">
          <Localized id="footer-feedback" />
        </a>
        <FooterLanguageButton />
      </nav>
    </footer>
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
  // Bumped when the dataset's settings change, which starts the workspace over too.
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);

  // For the recent folders on the start screen.
  useEffect(() => {
    if (dataset?.kind !== "folder" || !baseIri) return;
    rememberFolder(dataset.id, { name: dataset.name, baseIri });
  }, [dataset, baseIri, revision]);

  // A dataset from before a reload is being opened again, by Back or Forward.
  const [reopening, setReopening] = useState(false);

  // Without a dataset, the start screen.
  const enter = (next?: Dataset) => {
    if (!next) setFolders(listFolders());
    setDataset(next);
    setBaseIri(next?.configuredBaseIri());
    setEditing(false);
    setReopening(false);
  };

  const show = (opened: Dataset) => {
    writeParams({ dataset: opened });
    enter(opened);
  };

  useEffect(() => {
    if (dataset) openedDatasets.set(datasetParam(dataset), dataset);
  }, [dataset]);

  // Back and Forward to another dataset or the start screen; within a dataset, see Workspace.
  const onPopState = useEffectEvent(async () => {
    setEditing(false);
    const param = readParam("dataset");
    if (!reopening && param === (dataset && datasetParam(dataset))) return;
    const opened = param ? openedDatasets.get(param) : undefined;
    if (opened || !param) return enter(opened);
    setReopening(true);
    const reopened = await datasetFromUrl();
    // Unless the user went on meanwhile.
    if (readParam("dataset") === param) enter(reopened);
  });
  useEffect(() => {
    const listener = () => void onPopState();
    window.addEventListener("popstate", listener);
    return () => window.removeEventListener("popstate", listener);
  }, []);

  const openFolderDataset = async (name?: string) => {
    setError(undefined);
    const opened = await openFolder(name, { interactive: true }).catch((error: unknown) => {
      setError(String(error));
      return undefined;
    });
    if (opened) show(opened);
  };

  const close = () => {
    writeParams({});
    enter();
  };

  if (reopening) {
    return (
      <div className="app-message">
        <Localized id="loading" />
      </div>
    );
  }

  if (!dataset) {
    return (
      <DatasetPicker
        folders={folders}
        onOpenFolder={openFolderDataset}
        onOpenEndpoint={(connection) => show(sparqlDataset(connection))}
        onOpenExample={() => show(exampleDataset())}
        error={error}
      />
    );
  }

  const onSaved = (saved: string) => {
    // The files are other graphs now, a chosen one is chosen again.
    writeParams({ dataset }, { replace: true });
    setBaseIri(saved);
    setRevision((revision) => revision + 1);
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
        <FolderForm dataset={dataset} onSaved={onSaved} onCancel={close} />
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
      <ModalPresence>
        {editing &&
          (dataset.kind === "sparql" ? (
            <SparqlDialog
              current={findConnection(dataset.id)}
              onSaved={(saved) => {
                writeParams({ dataset }, { replace: true });
                setDataset(sparqlDataset(saved));
                setBaseIri(saved.baseIri);
                setRevision((revision) => revision + 1);
                setEditing(false);
              }}
              onClose={() => setEditing(false)}
            />
          ) : (
            <FolderDialog
              dataset={dataset}
              current={baseIri}
              onSaved={onSaved}
              onClose={() => setEditing(false)}
            />
          ))}
      </ModalPresence>
    </>
  );
}

// Changing a folder's settings: the form in a dialog, open from mount; closing it ends the change.
function FolderDialog({
  onClose,
  ...props
}: Omit<FolderFormProps, "onCancel"> & { onClose: () => void }) {
  return (
    <Dialog title={<Localized id="base-iri-change" />} className="app-dialog" onClose={onClose}>
      <FolderForm {...props} />
    </Dialog>
  );
}

type FolderFormProps = {
  dataset: Dataset;
  // The base IRI the folder has, when it is changed.
  current?: string;
  onSaved: (baseIri: string) => void;
  // Without it the form is in a dialog, which has a Cancel button itself.
  onCancel?: () => void;
};

function FolderForm({ dataset, current, onSaved, onCancel }: FolderFormProps) {
  const { l10n } = useLocalization();
  const suggested = current ? undefined : suggestBaseIri(dataset.id);
  return (
    <div className="app-new-model app-folder-settings">
      {!current && (
        <h2>
          <Localized id="folder-set-up" />
        </h2>
      )}
      <Localized
        id={current ? "base-iri-hint" : "folder-set-up-hint"}
        vars={{ iri: suggested ?? "" }}
        elems={{ code: <code /> }}
      >
        <p className="app-hint" />
      </Localized>
      {current && (
        <p className="app-hint">
          <Localized id="base-iri-files-unchanged" />
        </p>
      )}
      <DatasetForm
        kind={current ? "folder" : "newFolder"}
        suggestedBaseIri={suggested}
        folder={{ name: dataset.configuredName(), baseIri: current }}
        onSubmit={async (dataGraph) => {
          const folder = readFolder(dataGraph);
          const baseIri = new URL(folder.baseIri);
          await dataset.saveSettings({ name: folder.name, baseIri });
          onSaved(baseIri.toString());
        }}
        // In the renderer's form, whose own strings don't have the app's.
        actions={
          onCancel ? (
            <button type="button" className="st-button" onClick={onCancel}>
              {l10n.getString("choose-another-folder")}
            </button>
          ) : (
            <DialogFormActions submit={l10n.getString("save")} />
          )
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
  onOpenExample: () => void;
  error?: string;
};

function DatasetPicker({
  folders,
  onOpenFolder,
  onOpenEndpoint,
  onOpenExample,
  error,
}: DatasetPickerProps) {
  const [removed, setRemoved] = useState<string[]>([]);
  const [remembered] = useState(rememberedFolders);
  const [connections] = useState(listConnections);
  const [connecting, setConnecting] = useState(false);
  const recent: Recent[] = [
    ...use(folders).map((id) => ({
      kind: "folder" as const,
      id,
      ...(remembered[id] ?? { name: id }),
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
      saveFavorites(dataset, []);
      setRemoved((removed) => [...removed, datasetParam(dataset)]);
      if (datasetParam(dataset) === last) {
        writeParams({}, { replace: true });
        setLast(undefined);
      }
    } catch (error) {
      setRemoveError(String(error));
    }
  };

  return (
    <div className="app-start app-start--wide">
      <StartHero />
      <div className="app-start__cards">
        <StartCard
          kind="folder"
          art={<FolderArt />}
          title="open-folder"
          description={foldersSupported ? "open-folder-description" : "start-unsupported"}
          disabled={!foldersSupported}
          onClick={() => onOpenFolder()}
        />
        <StartCard
          kind="sparql"
          art={<EndpointArt />}
          title="connect-sparql"
          description="connect-sparql-description"
          onClick={() => setConnecting(true)}
        />
        <StartCard
          kind="example"
          art={<ExampleArt />}
          title="open-example"
          description="open-example-description"
          onClick={onOpenExample}
        />
      </div>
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
      <WhyLinkedData />
      <ModalPresence>
        {connecting && (
          <SparqlDialog onSaved={onOpenEndpoint} onClose={() => setConnecting(false)} />
        )}
      </ModalPresence>
    </div>
  );
}

// The messages of each point, `why-…-title` and `why-…-text`: first what linked data gives you, then
// what the manager adds.
const whyPoints = ["outlives", "shared", "links", "shapes", "standards", "insight"];

// Below the ways to start, for who does not know yet why they would.
function WhyLinkedData() {
  return (
    <section className="app-why" aria-labelledby="app-why-title">
      <h2 id="app-why-title">
        <Localized id="why-heading" />
      </h2>
      <ul className="app-why__points">
        {whyPoints.map((point) => (
          <li key={point}>
            <h3>
              <Localized id={`why-${point}-title`} />
            </h3>
            <p>
              <Localized id={`why-${point}-text`} />
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

type StartCardProps = {
  // Its colour, see app.css.
  kind: Dataset["kind"];
  art: ReactNode;
  // Message ids.
  title: string;
  description: string;
  disabled?: boolean;
  onClick: () => void;
};

// A way to start: the whole card is the button.
function StartCard({ kind, art, title, description, disabled, onClick }: StartCardProps) {
  return (
    <button
      type="button"
      className="app-card"
      data-kind={kind}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="app-card__art">{art}</span>
      <strong className="app-card__title">
        <Localized id={title} />
      </strong>
      <span className="app-card__description">
        <Localized id={description} />
      </span>
    </button>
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

// The cards' illustrations, white on the card's colour. What has a data-move shifts on hover, by its
// own --x, --y and --r (app.css).
const artProps = { viewBox: "0 0 320 160", "aria-hidden": true } as const;
const moveBy = (x: number, y: number, r = 0) =>
  ({ "--x": `${x}px`, "--y": `${y}px`, "--r": `${r}deg` }) as CSSProperties;

// Turtle files coming out of a folder.
const FolderArt = () => (
  <svg {...artProps}>
    <path className="app-art__soft" d="M98 54a8 8 0 0 1 8-8h34l12 12h62a8 8 0 0 1 8 8v66H98z" />
    {[
      { x: 116, y: 36, move: moveBy(-12, -10, -7) },
      { x: 164, y: 36, move: moveBy(12, -10, 7) },
      { x: 140, y: 26, move: moveBy(0, -12) },
    ].map(({ x, y, move }) => (
      <g key={x} data-move style={move}>
        <rect className="app-art__paper" x={x} y={y} width="40" height="60" rx="4" />
        <path className="app-art__ink" d={`M${x + 8} ${y + 14}h16m-16 9h24m-24 9h20`} />
      </g>
    ))}
    <path
      className="app-art__solid"
      d="M90 84a6 6 0 0 1 6-6h128a6 6 0 0 1 6 6l-6 48a8 8 0 0 1-8 7H104a8 8 0 0 1-8-7z"
    />
  </svg>
);

// A graph around the endpoint's database.
const EndpointArt = () => (
  <svg {...artProps}>
    <path
      className="app-art__line"
      d="M160 80L76 42M160 80L70 116M160 80L246 38M160 80L252 112M76 42L70 116M246 38L252 112"
    />
    {[
      { x: 76, y: 42, size: 12, move: moveBy(-5, -3) },
      { x: 70, y: 116, size: 9, move: moveBy(-5, 3) },
      { x: 246, y: 38, size: 9, move: moveBy(5, -3) },
      { x: 252, y: 112, size: 13, move: moveBy(5, 3) },
    ].map(({ x, y, size, move }) => (
      <circle key={y} data-move style={move} className="app-art__paper" cx={x} cy={y} r={size} />
    ))}
    <path className="app-art__solid" d="M124 52v56a36 13 0 0 0 72 0V52z" />
    <ellipse className="app-art__paper" cx="160" cy="52" rx="36" ry="13" />
    <path className="app-art__ink" d="M124 71a36 13 0 0 0 72 0M124 90a36 13 0 0 0 72 0" />
  </svg>
);

// A chef's hat with ingredients around it: the example is about recipes.
const ExampleArt = () => (
  <svg {...artProps}>
    <circle data-move style={moveBy(-8, -8)} className="app-art__soft" cx="78" cy="50" r="15" />
    <circle data-move style={moveBy(-10, 6)} className="app-art__soft" cx="94" cy="118" r="8" />
    <rect
      data-move
      style={moveBy(10, -8, 20)}
      className="app-art__soft"
      x="226"
      y="34"
      width="24"
      height="24"
      rx="5"
    />
    <path data-move style={moveBy(10, 8, -20)} className="app-art__soft" d="M238 98l15 26h-30z" />
    <g data-move style={moveBy(0, -8, -6)}>
      <path
        className="app-art__paper"
        d="M128 128V86a26 26 0 1 1 9-49a27 27 0 0 1 46 0a26 26 0 1 1 9 49v42a4 4 0 0 1-4 4h-56a4 4 0 0 1-4-4z"
      />
      <path className="app-art__ink" d="M128 116h64M148 82v18M172 82v18" />
    </g>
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
  const [id] = useState(() => current?.id ?? crypto.randomUUID());

  return (
    <Dialog
      title={<Localized id={current ? "sparql-change" : "sparql-new"} />}
      className="app-dialog"
      onClose={onClose}
    >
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
        actions={<DialogFormActions submit={l10n.getString(current ? "save" : "connect")} />}
      />
    </Dialog>
  );
}

// The chosen data model, by its graph name in the dataset.
type Selection = { file: NamedNode };

// The data models of a dataset, listed outside render: Workspace can render many times before it
// first commits, as the boundary above it retries, and React drops the state of every render that
// did not commit; a list started in useState would be started anew on each one. Listed again when
// the base IRI or the preferred languages changed, or when asked to.
const modelLists = new WeakMap<Dataset, { key: string; models: Promise<DatasetGraphs> }>();

function modelsOf(dataset: Dataset, languages: BCP47[], { fresh = false } = {}) {
  const key = [dataset.baseIri(), ...languages].join(" ");
  const listed = modelLists.get(dataset);
  if (!fresh && listed?.key === key) return listed.models;
  const models = listDatasetGraphs(dataset, languages);
  modelLists.set(dataset, { key, models });
  return models;
}

// The page about the dataset itself the URL is of, if any.
const readView = (): View | undefined =>
  readParam("file") ? undefined : views.find((view) => view === readParam("view"));

type WorkspaceProps = { dataset: Dataset; onClose: () => void; onEdit: () => void };

function Workspace({ dataset, onClose, onEdit }: WorkspaceProps) {
  const { languages } = useAppLanguage();
  const [modelsPromise, setModelsPromise] = useState(() => modelsOf(dataset, languages));
  // Another language gives the graphs other titles. In a transition, so the page stays meanwhile; an
  // open graph keeps its source (sourceOf), and so its unsaved changes.
  useEffect(() => {
    startTransition(() => setModelsPromise(modelsOf(dataset, languages)));
  }, [dataset, languages]);
  const [selection, setSelection] = useState<Selection | undefined>(() => {
    const path = readParam("file");
    return path ? { file: fileGraph(dataset, path) } : undefined;
  });
  const [view, setView] = useState(readView);
  // Bumped on every save, so the git panel looks at the files again.
  const [saves, setSaves] = useState(0);
  // The manager keeps the changes of a save that failed, but does not say why.
  const [saveError, setSaveError] = useState<unknown>();
  // Where the manager puts its search button: in the box of the logo.
  const [searchContainer, setSearchContainer] = useState<HTMLElement | null>(null);

  const manager = useRef<ShaclManagerHandle>(null);
  const { l10n } = useLocalization();
  const pendingChanges = () => manager.current?.getPending() ?? 0;
  // Leaving the open graph drops its unsaved changes: asked first.
  const mayLeave = async () => {
    const count = pendingChanges();
    return (
      count === 0 ||
      ask({
        title: l10n.getString("leave-title"),
        text: l10n.getString("leave-confirm", { count }),
        action: l10n.getString("leave"),
        cancel: l10n.getString("leave-stay"),
        isDestructive: true,
      })
    );
  };
  // Going back to where the browser already was, once that is what was answered.
  const leaving = useRef(false);

  // Back and Forward out of the graph can only be undone after the fact: the graph's URL is put back.
  // Before the other listeners, which would follow the new URL (the manager's router among them).
  const guardPopState = useEffectEvent((event: PopStateEvent) => {
    const file = selection && fileLabel(selection.file, dataset);
    if (readParam("dataset") === datasetParam(dataset) && readParam("file") === file) return;
    if (leaving.current) {
      leaving.current = false;
      return;
    }
    if (pendingChanges() === 0) return;
    const page = manager.current?.getPage();
    event.stopImmediatePropagation();
    history.pushState(
      null,
      "",
      `${location.pathname}${openGraphSearch()}${page ? `#${page}` : ""}`,
    );
    void mayLeave().then((yes) => {
      if (!yes) return;
      leaving.current = true;
      history.back();
    });
  });
  const guardUnload = useEffectEvent((event: BeforeUnloadEvent) => {
    if (pendingChanges() > 0) event.preventDefault();
  });
  useEffect(() => {
    const onPop = (event: PopStateEvent) => guardPopState(event);
    const onUnload = (event: BeforeUnloadEvent) => guardUnload(event);
    window.addEventListener("popstate", onPop, { capture: true });
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("popstate", onPop, { capture: true });
      window.removeEventListener("beforeunload", onUnload);
    };
  }, []);

  const select = async (next?: Selection, page?: string) => {
    if (!(await mayLeave())) return;
    writeParams({ dataset, file: next && fileLabel(next.file, dataset) }, { page });
    enter(next);
  };

  // The dataset's metadata is on the dataset's own page, at the top.
  const openGraph = async (file: NamedNode) => {
    const { metadata } = await modelsPromise;
    select(metadata.some((about) => about.file.equals(file)) ? undefined : { file });
  };

  const enter = (next?: Selection) => {
    // Back at the list: data models may have been added or declare another IRI by now.
    if (!next) {
      forgetSources(dataset);
      setModelsPromise(modelsOf(dataset, languages, { fresh: true }));
    }
    setSaveError(undefined);
    setSelection(next);
    setView(undefined);
  };

  // Its graphs were written here, not in the manager.
  const onDatasetChanged = () => {
    forgetSources(dataset);
    setSaves((saves) => saves + 1);
    // In a transition, so the page stays while the dataset is listed again.
    startTransition(() => setModelsPromise(modelsOf(dataset, languages, { fresh: true })));
  };

  const openView = (view: View) => {
    writeParams({ dataset, view });
    setView(view);
  };

  // Back and Forward between the graphs of this dataset and its list; another dataset is Shell's, a
  // page of the same graph the manager's.
  const onPopState = useEffectEvent(() => {
    if (readParam("dataset") !== datasetParam(dataset)) return;
    const path = readParam("file");
    if (path !== (selection && fileLabel(selection.file, dataset))) {
      enter(path ? { file: fileGraph(dataset, path) } : undefined);
    }
    setView(readView());
  });
  useEffect(() => {
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  return (
    <div className="app">
      <header className="app-bar">
        <div className="app-brand-box">
          <span className="app-brand" onClick={async () => (await mayLeave()) && onClose()}>
            <img src="/logo.svg" alt="" className="app-logo" />
            Manager
          </span>
          {/* The search, the manager's own in a graph, and the app's buttons, side by side. */}
          <span className="app-bar-actions">
            {selection ? (
              <span key="graph" ref={setSearchContainer} className="app-search" />
            ) : (
              <span key="dataset" className="app-search">
                <ErrorBoundary key={dataset.baseIri()} fallback={() => null}>
                  <Suspense>
                    <AppSearch
                      dataset={dataset}
                      modelsPromise={modelsPromise}
                      onOpen={(file, page) => select({ file }, page)}
                    />
                  </Suspense>
                </ErrorBoundary>
              </span>
            )}
            <AppHelpButton />
            <AppSettingsButton />
          </span>
        </div>
        <FilePath
          dataset={dataset}
          file={selection && fileLabel(selection.file, dataset)}
          page={view && `view-${view}`}
          modelsPromise={modelsPromise}
          onDataset={() => select()}
          onGraph={openGraph}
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
              ref={manager}
              dataset={dataset}
              onOpenGraph={(file, page) => select({ file }, page)}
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
                  startTransition(() =>
                    setModelsPromise(modelsOf(dataset, languages, { fresh: true })),
                  );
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
          {view === "dependencies" ? (
            <DependencyPage dataset={dataset} modelsPromise={modelsPromise} onOpen={openGraph} />
          ) : view === "query" ? (
            <QueryPage
              dataset={dataset}
              modelsPromise={modelsPromise}
              onOpen={(file, page) => select({ file }, page)}
              onChanged={onDatasetChanged}
            />
          ) : (
            <GraphPicker
              dataset={dataset}
              modelsPromise={modelsPromise}
              onSelect={(selection) => select(selection)}
              onChanged={onDatasetChanged}
              onEdit={onEdit}
              onView={openView}
            />
          )}
        </Suspense>
      )}
    </div>
  );
}

// Where you are, by name: the dataset, which leads back to its graphs, then the open graph, a field to
// switch to another one. Or a page about the dataset itself, by the message id of its title.
function FilePath({
  dataset,
  file,
  page,
  modelsPromise,
  onDataset,
  onGraph,
}: {
  dataset: Dataset;
  file?: string;
  page?: string;
  modelsPromise: Promise<DatasetGraphs>;
  onDataset: () => void;
  onGraph: (file: NamedNode) => void;
}) {
  // Its path until its label is there (GraphSwitcher). Without its .ttl: the file format is no part of
  // where you are.
  const shown = file?.replace(/\.ttl$/i, "");
  const graph = (
    <span className="app-path__segment" aria-current="page">
      {shown}
    </span>
  );

  // The title its metadata gives the dataset, its own name until that is read or without one.
  const name = (
    <ErrorBoundary key={dataset.baseIri()} fallback={() => dataset.name}>
      <Suspense fallback={dataset.name}>
        <DatasetTitle dataset={dataset} modelsPromise={modelsPromise} />
      </Suspense>
    </ErrorBoundary>
  );

  return (
    <Localized id="location" attrs={{ "aria-label": true }}>
      <nav className="app-path">
        <ol>
          <li>
            {file || page ? (
              <Localized
                id="location-dataset"
                vars={{ baseIri: dataset.baseIri() }}
                attrs={{ title: true }}
              >
                <button type="button" className="app-path__segment" onClick={onDataset}>
                  {name}
                </button>
              </Localized>
            ) : (
              <span className="app-path__segment" aria-current="page" title={dataset.baseIri()}>
                {name}
              </span>
            )}
          </li>
          {file && shown && (
            <li>
              {/* Only the path while the dataset is read, or when it can't be. */}
              <ErrorBoundary key={dataset.baseIri()} fallback={() => graph}>
                <Suspense fallback={graph}>
                  <GraphSwitcher
                    dataset={dataset}
                    modelsPromise={modelsPromise}
                    file={file}
                    fallback={shown}
                    onOpen={onGraph}
                  />
                </Suspense>
              </ErrorBoundary>
            </li>
          )}
          {page && (
            <li>
              <span className="app-path__segment" aria-current="page">
                <Localized id={page} />
              </span>
            </li>
          )}
        </ol>
      </nav>
    </Localized>
  );
}

function DatasetTitle({
  dataset,
  modelsPromise,
}: {
  dataset: Dataset;
  modelsPromise: Promise<DatasetGraphs>;
}) {
  const { metadata } = use(modelsPromise);
  return metadata[0]?.title ?? dataset.name;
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
  // The dataset is to be listed again.
  onChanged: () => void;
  onEdit: () => void;
  onView: (view: View) => void;
};

function GraphPicker({
  dataset,
  modelsPromise,
  onSelect,
  onChanged,
  onEdit,
  onView,
}: GraphPickerProps) {
  const graphs = use(modelsPromise);
  const count =
    graphs.models.length + graphs.dataGraphs.length + graphs.metadata.length + graphs.plain.length;
  // A dataset has one; without it, the page goes by the dataset's name.
  const [metadata] = graphs.metadata;
  const connection = dataset.kind === "sparql" ? findConnection(dataset.id) : undefined;
  const [editingMetadata, setEditingMetadata] = useState(false);
  const [creating, setCreating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string>();
  const { l10n } = useLocalization();
  const download = async () => {
    setDownloadError(undefined);
    setDownloading(true);
    try {
      await downloadDataset(dataset, metadata?.title ?? dataset.name);
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : String(error));
    } finally {
      setDownloading(false);
    }
  };
  // The metadata graph has no page of its own: it is at the top of this one, opened, and with a glow
  // around it for a moment, as it can be in view already.
  const metadataBox = useRef<HTMLDivElement>(null);
  const showMetadata = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    for (const group of metadataBox.current?.querySelectorAll("details") ?? []) group.open = true;
    const lit = {
      borderColor: "color-mix(in srgb, var(--st-color-metadata) 50%, transparent)",
      boxShadow: "0 0 16px 2px color-mix(in srgb, var(--st-color-metadata) 45%, transparent)",
    };
    metadataBox.current?.animate(
      [{}, { ...lit, offset: 0.15 }, { ...lit, offset: 0.55 }, {}],
      1500,
    );
  };

  // Next to the menu, and in it on a narrow screen (layout.css).
  const editMetadataButton = (
    <button type="button" className="st-button" onClick={() => setEditingMetadata(true)}>
      <Localized id="metadata-edit" />
    </button>
  );

  const createButton = (
    <button
      type="button"
      className="st-button app-folder__create"
      onClick={() => setCreating(true)}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
      <Localized id="new-model" />
    </button>
  );

  return (
    <div className="app-start app-start--wide app-folder">
      {dataset.kind === "example" && (
        <p className="app-hint">
          <Localized id="example-hint" />
        </p>
      )}
      {/* The dataset itself, by its metadata. */}
      <section className="app-metadata">
        <header className="app-folder__header">
          <h1>{metadata?.title ?? dataset.name}</h1>
          <div className="st-heading__actions">
            {editMetadataButton}
            <ActionsMenu>
              {count > 0 && (
                <button type="button" className="st-button" onClick={() => onView("query")}>
                  <Localized id="view-query" />
                </button>
              )}
              {count > 1 && (
                <button type="button" className="st-button" onClick={() => onView("dependencies")}>
                  <Localized id="view-dependencies" />
                </button>
              )}
              {count > 0 && (
                <button
                  type="button"
                  className="st-button"
                  title={l10n.getString("download-hint")}
                  disabled={downloading}
                  onClick={(event) => {
                    event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
                    void download();
                  }}
                >
                  <Localized id="download" />
                </button>
              )}
              <span className="st-actions-menu__narrow">{editMetadataButton}</span>
              {dataset.kind !== "example" && (
                <button type="button" className="st-button" onClick={onEdit}>
                  <Localized id="storage-settings-edit" />
                </button>
              )}
            </ActionsMenu>
          </div>
        </header>
        {downloadError && (
          <p className="app-error" role="alert">
            <Localized id="download-failed" vars={{ error: downloadError }} />
          </p>
        )}
        {metadata && (
          <div className="app-settings" ref={metadataBox}>
            <DatasetMetadata metadata={metadata} />
          </div>
        )}
      </section>
      <ModalPresence>
        {editingMetadata && (
          <DatasetMetadataDialog
            dataset={dataset}
            metadata={metadata}
            onSaved={() => {
              setEditingMetadata(false);
              onChanged();
            }}
            onClose={() => setEditingMetadata(false)}
          />
        )}
      </ModalPresence>
      {/* Where the dataset is, as long as no metadata tells what it is. */}
      {!metadata && (
        <section>
          <h2>
            <Localized id="dataset-settings" />
          </h2>
          <div className="app-settings">
            <DatasetSettings
              kind={dataset.kind === "sparql" ? "sparql" : "folder"}
              connection={connection}
              folder={{ name: dataset.name, baseIri: dataset.baseIri() }}
            />
          </div>
        </section>
      )}
      <section>
        <h2>
          <Localized id="data-models" />
        </h2>
        {count === 0 ? (
          <>
            <p>
              <Localized id="no-models" vars={{ kind: dataset.kind }} />
            </p>
            {createButton}
          </>
        ) : (
          <FileBrowser
            dataset={dataset}
            graphs={graphs}
            action={createButton}
            onChanged={onChanged}
            onOpen={(file) =>
              graphs.metadata.some((about) => about.file.equals(file))
                ? showMetadata()
                : onSelect({ file })
            }
          />
        )}
      </section>
      <ModalPresence>
        {creating && (
          <Dialog
            title={<Localized id="new-model" />}
            className="app-dialog app-new-graph"
            onClose={() => setCreating(false)}
          >
            <Localized
              id="new-model-hint"
              vars={{ iri: fileGraph(dataset, "model").value, kind: dataset.kind }}
              elems={{ code: <code /> }}
            >
              <p className="app-hint" />
            </Localized>
            <NewGraphForm
              kind={dataset.kind === "sparql" ? "sparql" : "folder"}
              onSubmit={async ({ file, types }) => {
                const graph = fileGraph(dataset, file);
                await createGraph(dataset, graph, types);
                setCreating(false);
                onSelect({ file: graph });
              }}
              actions={<DialogFormActions submit={l10n.getString("create")} />}
            />
          </Dialog>
        )}
      </ModalPresence>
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
  ref: Ref<ShaclManagerHandle>;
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
  ref,
  dataset,
  onOpenGraph,
  modelsPromise,
  selection,
  onSaved,
  onSaveFailed,
  searchContainer,
}: ManagerProps) {
  const { language } = useAppLanguage();
  const { l10n } = useLocalization();
  const listed = use(modelsPromise);
  const { models, dataGraphs, plain } = listed;
  const suggestions = useMemo(() => {
    // Listed again: the graphs may be others by now.
    forgetSuggestions(dataset);
    return termSuggestions(dataset, listed);
  }, [dataset, listed]);
  const searched = useMemo(() => searchedDataset(dataset, listed), [dataset, listed]);
  // An existing file decides its own IRI; a new one is named after its file. A data graph opens
  // in the manager too, by the IRI it declares.
  const data = dataGraphs.find(({ file }) => file.equals(selection.file));
  const other = plain.find(({ file }) => file.equals(selection.file));
  const model = useMemo(
    () =>
      models.find(({ file }) => file.equals(selection.file)) ?? {
        file: selection.file,
        iri: data?.iri ?? other?.iri ?? selection.file,
        types: [],
        things: 0,
        dataGraphs: [],
      },
    [models, data, other, selection],
  );
  const source = sourceOf(dataset, model, models);
  // A link to a graph of the dataset, by its name or the IRI it declares, opens it here, on the
  // manager's page given.
  const graphLink = useMemo(
    () => graphLinkOf(dataset, { models, dataGraphs, plain }, onOpenGraph, model.file),
    [models, dataGraphs, plain, model, dataset, onOpenGraph],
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
      ref={ref}
      dataModelIRI={model.iri}
      linkedGraphTypes={linkedGraphTypes}
      shapesGraphIRIs={shapesGraphIRIs}
      graphLink={graphLink}
      graphs={graphs}
      searchContainer={searchContainer}
      searchedDataset={searched}
      corsProxyUrl={CORS_PROXY_URL}
      interfaceLanguage={language}
      runQuery={runQueryOf(dataset, l10n)}
      termSuggestions={suggestions}
      loadGraph={source.loadGraph}
      onSubmit={async (changes) => {
        try {
          await source.save(changes);
        } catch (error) {
          onSaveFailed(error);
          // The manager keeps the changes pending.
          throw error;
        }
        forgetSuggestions(dataset);
        onSaved(changesRoles(changes));
      }}
    />
  );
}
