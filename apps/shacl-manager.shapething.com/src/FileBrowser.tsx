import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import type { CSSProperties } from "react";
import {
  fileLabel,
  type DataGraphFile,
  type DataModelFile,
  type Project,
  type ProjectGraphs,
} from "./project.ts";

// A graph in the browser: a data model, or a data graph that is linked to no data model (a linked
// one is listed under its data models instead).
type Entry = { kind: "model"; graph: DataModelFile } | { kind: "data"; graph: DataGraphFile };

// A folder in the browser: its subfolders and the graphs directly in it.
type Directory = {
  name: string;
  path: string;
  directories: Map<string, Directory>;
  files: { name: string; entry: Entry }[];
};

// The graphs are named by their path in the project, a/b/model.ttl; the tree is rebuilt from
// those.
function buildTree({ models, dataGraphs }: ProjectGraphs, project: Project): Directory {
  const root: Directory = { name: project.name, path: "", directories: new Map(), files: [] };
  const entries: Entry[] = [
    ...models.map((graph) => ({ kind: "model", graph }) as const),
    ...dataGraphs
      .filter(({ shapesGraphs }) => shapesGraphs.length === 0)
      .map((graph) => ({ kind: "data", graph }) as const),
  ];
  for (const entry of entries) {
    const segments = fileLabel(entry.graph.file, project).split("/");
    const name = segments.pop()!;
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
    directory.files.push({ name, entry });
  }
  return root;
}

const count = (directory: Directory): number =>
  directory.files.length +
  [...directory.directories.values()].reduce((sum, child) => sum + count(child), 0);

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

type FileBrowserProps = {
  project: Project;
  graphs: ProjectGraphs;
  onOpen: (file: NamedNode) => void;
};

export function FileBrowser({ project, graphs, onOpen }: FileBrowserProps) {
  const root = buildTree(graphs, project);

  return (
    <Localized id="file-browser" vars={{ project: project.name }} attrs={{ "aria-label": true }}>
      <div className="file-browser" role="tree">
        <div className="file-browser__head" aria-hidden="true">
          <span>
            <Localized id="file-browser-name" />
          </span>
          <span>
            <Localized id="file-browser-model" />
          </span>
        </div>
        <DirectoryContents
          directory={root}
          depth={0}
          project={project}
          graphs={graphs}
          onOpen={onOpen}
        />
      </div>
    </Localized>
  );
}

type DirectoryContentsProps = {
  directory: Directory;
  depth: number;
  project: Project;
  graphs: ProjectGraphs;
  onOpen: (file: NamedNode) => void;
};

function DirectoryContents({ directory, depth, project, graphs, onOpen }: DirectoryContentsProps) {
  const indent = { "--depth": depth } as CSSProperties;
  const kind = project.kind;

  return (
    <>
      {[...directory.directories.values()].sort(byName).map((child) => (
        <details key={child.path} className="file-browser__dir" open role="treeitem">
          <summary className="file-browser__row" style={indent}>
            <span className="file-browser__name">
              <Chevron />
              <FolderIcon />
              {child.name}
            </span>
            <span className="file-browser__meta">
              <Localized id="file-browser-count" vars={{ count: count(child), kind }} />
            </span>
          </summary>
          <div role="group">
            <DirectoryContents
              directory={child}
              depth={depth + 1}
              project={project}
              graphs={graphs}
              onOpen={onOpen}
            />
          </div>
        </details>
      ))}
      {directory.files
        .sort(byName)
        .map(({ name, entry }) =>
          entry.kind === "model" ? (
            <ModelRow
              key={entry.graph.file.value}
              name={name}
              model={entry.graph}
              depth={depth}
              project={project}
              graphs={graphs}
              onOpen={onOpen}
            />
          ) : (
            <DataGraphRow
              key={entry.graph.file.value}
              name={name}
              graph={entry.graph}
              depth={depth}
            />
          ),
        )}
    </>
  );
}

// The file format is no part of a graph's name.
const withoutExtension = (name: string) => name.replace(/\.ttl$/i, "");

type ModelRowProps = {
  name: string;
  model: DataModelFile;
  depth: number;
  project: Project;
  graphs: ProjectGraphs;
  onOpen: (file: NamedNode) => void;
};

// A data model, and under it the data graphs linked to it, by their path in the project: they can
// be in another folder.
function ModelRow({ name, model, depth, project, graphs, onOpen }: ModelRowProps) {
  const indent = { "--depth": depth } as CSSProperties;
  const dataGraphs = model.dataGraphs
    .map((file) => graphs.dataGraphs.find((graph) => graph.file.equals(file)))
    .filter((graph) => !!graph);
  return (
    <>
      <button
        type="button"
        role="treeitem"
        className="file-browser__row file-browser__file"
        style={indent}
        onClick={() => onOpen(model.file)}
      >
        <span className="file-browser__name">
          <FileIcon />
          {withoutExtension(name)}
        </span>
        <GraphDescription graph={model} />
      </button>
      {dataGraphs.map((graph) => (
        <DataGraphRow
          key={graph.file.value}
          name={fileLabel(graph.file, project)}
          graph={graph}
          depth={depth + 1}
        />
      ))}
    </>
  );
}

// A data graph: it has no page yet, the lenses that show one are still to come.
function DataGraphRow({
  name,
  graph,
  depth,
}: {
  name: string;
  graph: DataGraphFile;
  depth: number;
}) {
  return (
    <div
      role="treeitem"
      className="file-browser__row file-browser__data"
      style={{ "--depth": depth } as CSSProperties}
    >
      <span className="file-browser__name">
        <DataIcon />
        {withoutExtension(name)}
      </span>
      <span className="file-browser__model">
        <span className="file-browser__kind">
          <Localized id="file-browser-data-graph" />
        </span>
        <GraphDescription graph={graph} />
      </span>
    </div>
  );
}

function GraphDescription({ graph }: { graph: DataModelFile | DataGraphFile }) {
  return (
    <span className="file-browser__model">
      {graph.title && <span className="file-browser__title">{graph.title}</span>}
      {!graph.iri.equals(graph.file) && (
        <span className="file-browser__iri" title={graph.iri.value}>
          {graph.iri.value}
        </span>
      )}
    </span>
  );
}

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

const FolderIcon = () => (
  <svg {...iconProps} className="file-browser__icon file-browser__icon--folder">
    <path d="M1.5 3.5h4.5l1.5 1.5h7v8.5h-13z" />
  </svg>
);

const FileIcon = () => (
  <svg {...iconProps} className="file-browser__icon">
    <path d="M3.5 1.5h6l3 3v10h-9z" />
    <path d="M9.5 1.5v3h3" />
  </svg>
);

// Rows of records: a data graph.
const DataIcon = () => (
  <svg {...iconProps} className="file-browser__icon">
    <path d="M2.5 3.5h11v9h-11z" />
    <path d="M2.5 6.5h11M2.5 9.5h11" />
  </svg>
);
