import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { sh } from "@shapething/shacl-renderer";
import {
  createContext,
  use,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import { GraphMenu } from "./GraphMenu.tsx";
import { HelpButton } from "./HelpButton.tsx";
import {
  ExpandBelowHint,
  graphKindMessage,
  GraphTypeChips,
  isExpandBelowClick,
  isOnExpandBelowHint,
} from "./manager/index.tsx";
import {
  fileLabel,
  type DataGraphFile,
  type DataModelFile,
  type GraphType,
  type PlainGraphFile,
  type Dataset,
  type DatasetGraphs,
} from "./dataset.ts";
import { favoritesOf, saveFavorites } from "./favorites.ts";

// A graph in the browser, once: a data model, a data graph, both, the dataset's metadata, or neither (a
// graph with no role).
type Entry = {
  file: NamedNode;
  model?: DataModelFile;
  data?: DataGraphFile;
  metadata?: PlainGraphFile;
  plain?: PlainGraphFile;
};

// A folder in the browser: its subfolders and the graphs directly in it.
type Directory = {
  name: string;
  path: string;
  directories: Map<string, Directory>;
  files: Entry[];
};

export function entriesOf({ models, dataGraphs, metadata, plain }: DatasetGraphs): Entry[] {
  const entries = new Map<string, Entry>();
  const entry = (file: NamedNode) => {
    let found = entries.get(file.value);
    if (!found) entries.set(file.value, (found = { file }));
    return found;
  };
  for (const model of models) entry(model.file).model = model;
  for (const data of dataGraphs) entry(data.file).data = data;
  for (const about of metadata) entry(about.file).metadata = about;
  for (const withoutRole of plain) entry(withoutRole.file).plain = withoutRole;
  return [...entries.values()];
}

// The graphs are named by their path in the dataset, a/b/model.ttl; the tree is rebuilt from
// those.
function buildTree(entries: Entry[], dataset: Dataset): Directory {
  const root: Directory = { name: dataset.name, path: "", directories: new Map(), files: [] };
  for (const entry of entries) {
    const segments = fileLabel(entry.file, dataset).split("/");
    segments.pop();
    let directory = root;
    for (const segment of segments) {
      let next = directory.directories.get(segment);
      if (!next) {
        const path = directory.path ? `${directory.path}/${segment}` : segment;
        next = { name: segment, path, directories: new Map(), files: [] };
        directory.directories.set(segment, next);
      }
      directory = next;
    }
    directory.files.push(entry);
  }
  return root;
}

const count = (directory: Directory): number =>
  directory.files.length +
  [...directory.directories.values()].reduce((sum, child) => sum + count(child), 0);

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

export const describedBy = ({ model, data, metadata, plain }: Entry) =>
  model ?? data ?? metadata ?? plain;

// What a graph is called: the label it declares, else its local name, its file's.
export const nameOf = (entry: Entry) =>
  describedBy(entry)?.title ?? decodeURI(entry.file.value.replace(/^.*[/#](?=.)/, ""));
export const byLabel = (a: Entry, b: Entry) => nameOf(a).localeCompare(nameOf(b));

// Whether a graph's path, name or IRI has the text typed in a search.
export const matchesText = (entry: Entry, text: string, dataset: Dataset) =>
  [fileLabel(entry.file, dataset), describedBy(entry)?.title, describedBy(entry)?.iri.value].some(
    (value) => value?.toLowerCase().includes(text.trim().toLowerCase()),
  );

type FileBrowserProps = {
  dataset: Dataset;
  graphs: DatasetGraphs;
  onOpen: (file: NamedNode) => void;
  // A graph was renamed or deleted: they are to be listed again.
  onChanged: () => void;
  // Right above the graphs, at the end.
  action: ReactNode;
};

export function FileBrowser({ dataset, graphs, onOpen, onChanged, action }: FileBrowserProps) {
  const [failure, setFailure] = useState<{ id: string; error: unknown }>();
  const [text, setText] = useState("");
  // The types whose graphs show, by IRI; none chosen shows all.
  const [chosen, setChosen] = useState<string[]>([]);
  const entries = entriesOf(graphs);
  const types = new Map(entries.flatMap(filterTypes).map((type) => [typeKey(type), type]));
  // A chosen type can be gone once the dataset is listed again.
  const active = chosen.filter((key) => types.has(key));
  const shown = entries.filter(
    (entry) =>
      (active.length === 0 || filterTypes(entry).some((type) => active.includes(typeKey(type)))) &&
      matchesText(entry, text, dataset),
  );
  const [favorites, setFavorites] = useState(() => favoritesOf(dataset));
  const toggleFavorite = (path: string) => {
    const next = favorites.includes(path)
      ? favorites.filter((other) => other !== path)
      : [...favorites, path];
    saveFavorites(dataset, next);
    setFavorites(next);
  };
  // The favorites are on top, out of their folders.
  const isFavorite = (entry: Entry) => favorites.includes(fileLabel(entry.file, dataset));
  const favoriteFiles = shown.filter(isFavorite).sort(byLabel);
  // Then the dataset's metadata, out of its folder too: it is about all of them.
  const metadataFiles = shown.filter((entry) => entry.metadata && !isFavorite(entry)).sort(byLabel);
  const root = buildTree(
    shown.filter((entry) => !entry.metadata && !isFavorite(entry)),
    dataset,
  );

  const menuOf = (entry: Entry) => (
    <GraphMenu
      dataset={dataset}
      file={entry.file}
      name={nameOf(entry)}
      references={
        new Set(
          graphs.dependencies
            .filter(({ from, to }) => to.equals(entry.file) && !from.equals(entry.file))
            .map(({ from }) => from.value),
        ).size
      }
      onChanged={() => {
        // Those of a graph that is gone, or has another path.
        setFavorites(favoritesOf(dataset));
        onChanged();
      }}
      onError={(id, error) => setFailure({ id, error })}
    />
  );

  return (
    <MenuContext value={menuOf}>
      <div className="file-browser-tools">
        <Localized id="file-browser-search" attrs={{ placeholder: true, "aria-label": true }}>
          <input
            type="search"
            className="st-input"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </Localized>
        {types.size > 1 && (
          <Localized id="file-browser-types" attrs={{ "aria-label": true }}>
            <div role="group" className="file-browser-tools__types">
              {[...types].map(([key, type]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active.includes(key)}
                  onClick={() =>
                    setChosen(
                      active.includes(key)
                        ? active.filter((other) => other !== key)
                        : [...active, key],
                    )
                  }
                >
                  <GraphTypeChips types={type ? [type] : []} fallback="named-graph" />
                </button>
              ))}
            </div>
          </Localized>
        )}
      </div>
      <div className="file-browser-above">
        <TypeHelp types={[...types.values()]} />
        {action}
      </div>
      {failure && (
        <p className="app-error" role="alert">
          <Localized
            id={failure.id}
            vars={{
              error: failure.error instanceof Error ? failure.error.message : String(failure.error),
            }}
          />
        </p>
      )}
      {shown.length === 0 ? (
        <p role="status">
          <Localized id="file-browser-no-match" />
        </p>
      ) : (
        <Localized
          id="file-browser"
          vars={{ dataset: dataset.name }}
          attrs={{ "aria-label": true }}
        >
          <div className="file-browser" role="tree">
            {favoriteFiles.map((entry) => (
              <FileRow
                key={entry.file.value}
                entry={entry}
                favorite
                onOpen={() => onOpen(entry.file)}
                onToggleFavorite={() => toggleFavorite(fileLabel(entry.file, dataset))}
              />
            ))}
            {metadataFiles.map((entry) => (
              <FileRow
                key={entry.file.value}
                entry={entry}
                onOpen={() => onOpen(entry.file)}
                onToggleFavorite={() => toggleFavorite(fileLabel(entry.file, dataset))}
              />
            ))}
            <DirectoryContents
              directory={root}
              depth={0}
              dataset={dataset}
              onOpen={onOpen}
              onToggleFavorite={toggleFavorite}
            />
          </div>
        </Localized>
      )}
    </MenuContext>
  );
}

// The menu of a graph's row, however deep in the folders.
const MenuContext = createContext<(entry: Entry) => ReactNode>(() => null);

// What the types of the graphs are, for who sees them for the first time: a line for each there is, and where
// there is more to read (topics.ts).
const typeTopics: Record<string, { message: string; topic: string }> = {
  "graph-kind-knowledge": { message: "graph-kind-knowledge-about", topic: "ontology" },
  "graph-kind-shapes": { message: "graph-kind-shapes-about", topic: "shapes-graph" },
  "graph-kind-data": { message: "graph-kind-data-about", topic: "data-graph" },
  "graph-kind-metadata": { message: "graph-kind-metadata-about", topic: "dataset" },
  "graph-kind-visualisations": {
    message: "graph-kind-visualisations-about",
    topic: "visualisation-graph",
  },
};

function TypeHelp({ types }: { types: (GraphType | undefined)[] }) {
  const explained = types.flatMap((type) => {
    const kind = type && graphKindMessage(type.type, type.metadata);
    const about = kind && typeTopics[kind];
    return about ? [{ type, ...about }] : [];
  });
  if (explained.length === 0) return null;
  return (
    <details className="file-browser-help">
      <summary>
        <Localized id="file-browser-help" />
      </summary>
      <ul>
        {explained.map(({ type, message, topic }) => (
          <li key={topic}>
            <GraphTypeChips types={[type]} fallback="named-graph" />
            <span>
              <Localized id={message} />{" "}
              <HelpButton topic={topic} className="app-link">
                <Localized id="read-more" />
              </HelpButton>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

// Opens a folder with every folder in it. The browser keeps which are open, so on the elements.
function expandBelow(event: MouseEvent<HTMLElement>) {
  if (!isExpandBelowClick(event) || !isOnExpandBelowHint(event)) return;
  event.preventDefault();
  const folder = event.currentTarget.closest("details")!;
  for (const each of [folder, ...folder.querySelectorAll("details")]) each.open = true;
}

type DirectoryContentsProps = {
  directory: Directory;
  depth: number;
  dataset: Dataset;
  onOpen: (file: NamedNode) => void;
  // By the graph's path in the dataset.
  onToggleFavorite: (path: string) => void;
};

function DirectoryContents({
  directory,
  depth,
  dataset,
  onOpen,
  onToggleFavorite,
}: DirectoryContentsProps) {
  const indent = { "--depth": depth } as CSSProperties;

  return (
    <>
      {[...directory.directories.values()].sort(byName).map((child) => (
        <details key={child.path} className="file-browser__dir" open role="treeitem">
          <summary className="file-browser__row" style={indent} onClick={expandBelow}>
            <span className="file-browser__name">
              <ExpandBelowHint>
                <Chevron />
              </ExpandBelowHint>
              {child.name}
            </span>
            <span className="file-browser__meta">
              <Localized
                id="file-browser-count"
                vars={{ count: count(child), kind: dataset.kind }}
              />
            </span>
          </summary>
          <div role="group">
            <DirectoryContents
              directory={child}
              depth={depth + 1}
              dataset={dataset}
              onOpen={onOpen}
              onToggleFavorite={onToggleFavorite}
            />
          </div>
        </details>
      ))}
      {directory.files.sort(byLabel).map((entry) => (
        <FileRow
          key={entry.file.value}
          entry={entry}
          depth={depth}
          onOpen={() => onOpen(entry.file)}
          onToggleFavorite={() => onToggleFavorite(fileLabel(entry.file, dataset))}
        />
      ))}
    </>
  );
}

type FileRowProps = {
  entry: Entry;
  depth?: number;
  favorite?: boolean;
  onOpen: () => void;
  onToggleFavorite: () => void;
};

// A graph, by its name over its IRI, with its own rdf:type(s) as chips, as the data model page's
// heading shows them, and how much it holds: the columns of a row.
export function GraphSummary({ entry }: { entry: Entry }) {
  const iri = (describedBy(entry)?.iri ?? entry.file).value;
  return (
    <>
      <span className="file-browser__graph">
        <span className="file-browser__title">{nameOf(entry)}</span>
        <span className="file-browser__iri" title={iri}>
          {iri}
        </span>
      </span>
      <GraphTypeChips types={typesOf(entry)} fallback="named-graph" />
      <span className="file-browser__things">
        {/* Metadata is about the dataset: it holds no things of its own. */}
        {!entry.metadata && (
          <Localized id="file-browser-things" vars={{ count: describedBy(entry)?.things ?? 0 }} />
        )}
      </span>
    </>
  );
}

// A graph's row opens it, the star at its end makes it a favorite.
function FileRow({ entry, depth = 0, favorite = false, onOpen, onToggleFavorite }: FileRowProps) {
  const name = nameOf(entry);
  return (
    <div className="file-browser__item" role="none" data-favorite={favorite || undefined}>
      <button
        type="button"
        role="treeitem"
        className="file-browser__row file-browser__file"
        style={{ "--depth": depth } as CSSProperties}
        onClick={onOpen}
      >
        <GraphSummary entry={entry} />
      </button>
      <Localized
        id={favorite ? "file-browser-unfavorite" : "file-browser-favorite"}
        vars={{ name }}
        attrs={{ title: true, "aria-label": true }}
      >
        <button type="button" className="file-browser__star" onClick={onToggleFavorite}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z" />
          </svg>
        </button>
      </Localized>
      {use(MenuContext)(entry)}
    </div>
  );
}

// A graph's own rdf:type(s), as the data model page's heading shows them for the graph itself. A
// graph that is a data graph by a link (sh:dataGraph) is one too, and says so on its page.
export function typesOf(entry: Entry): GraphType[] {
  const declared = describedBy(entry)?.types ?? [];
  if (!entry.data) return declared;
  return declared.some(({ type }) => type.equals(sh("DataGraph")))
    ? declared
    : [...declared, { type: sh("DataGraph") }];
}

// The types to filter a graph by: undefined for one that has none, shown as "Named graph".
const filterTypes = (entry: Entry): (GraphType | undefined)[] => {
  const types = typesOf(entry);
  return types.length ? types : [undefined];
};
// A dcat:Dataset that is not the dataset's metadata is another type to filter by.
const typeKey = (type?: GraphType) =>
  type ? `${type.metadata ? "metadata " : ""}${type.type.value}` : "";

const iconProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.25,
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const Chevron = () => (
  <svg {...iconProps} className="file-browser__chevron">
    <path d="M6 4l4 4-4 4" strokeLinecap="round" />
  </svg>
);
