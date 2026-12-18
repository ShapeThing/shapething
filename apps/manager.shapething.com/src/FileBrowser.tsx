import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { sh } from "@shapething/shacl-renderer";
import type { CSSProperties } from "react";
import { GraphTypeChips } from "./manager/index.tsx";
import {
  fileLabel,
  type DataGraphFile,
  type DataModelFile,
  type GraphType,
  type PlainGraphFile,
  type Dataset,
  type DatasetGraphs,
} from "./dataset.ts";

// A graph in the browser, once: a data model, a data graph, both, or neither (a graph with no role).
type Entry = {
  file: NamedNode;
  model?: DataModelFile;
  data?: DataGraphFile;
  plain?: PlainGraphFile;
};

// A folder in the browser: its subfolders and the graphs directly in it.
type Directory = {
  name: string;
  path: string;
  directories: Map<string, Directory>;
  files: { name: string; entry: Entry }[];
};

function entriesOf({ models, dataGraphs, plain }: DatasetGraphs): Entry[] {
  const entries = new Map<string, Entry>();
  const entry = (file: NamedNode) => {
    let found = entries.get(file.value);
    if (!found) entries.set(file.value, (found = { file }));
    return found;
  };
  for (const model of models) entry(model.file).model = model;
  for (const data of dataGraphs) entry(data.file).data = data;
  for (const withoutRole of plain) entry(withoutRole.file).plain = withoutRole;
  return [...entries.values()];
}

// The graphs are named by their path in the dataset, a/b/model.ttl; the tree is rebuilt from
// those.
function buildTree(graphs: DatasetGraphs, dataset: Dataset): Directory {
  const root: Directory = { name: dataset.name, path: "", directories: new Map(), files: [] };
  for (const entry of entriesOf(graphs)) {
    const segments = fileLabel(entry.file, dataset).split("/");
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
  dataset: Dataset;
  graphs: DatasetGraphs;
  onOpen: (file: NamedNode) => void;
};

export function FileBrowser({ dataset, graphs, onOpen }: FileBrowserProps) {
  const root = buildTree(graphs, dataset);

  return (
    <Localized id="file-browser" vars={{ dataset: dataset.name }} attrs={{ "aria-label": true }}>
      <div className="file-browser" role="tree">
        <div className="file-browser__head" aria-hidden="true">
          <span>
            <Localized id="file-browser-name" />
          </span>
          <span>
            <Localized id="file-browser-contents" />
          </span>
        </div>
        <DirectoryContents directory={root} depth={0} dataset={dataset} onOpen={onOpen} />
      </div>
    </Localized>
  );
}

type DirectoryContentsProps = {
  directory: Directory;
  depth: number;
  dataset: Dataset;
  onOpen: (file: NamedNode) => void;
};

function DirectoryContents({ directory, depth, dataset, onOpen }: DirectoryContentsProps) {
  const indent = { "--depth": depth } as CSSProperties;

  return (
    <>
      {[...directory.directories.values()].sort(byName).map((child) => (
        <details key={child.path} className="file-browser__dir" open role="treeitem">
          <summary className="file-browser__row" style={indent}>
            <span className="file-browser__name">
              <Chevron />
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
            />
          </div>
        </details>
      ))}
      {directory.files.sort(byName).map(({ name, entry }) => (
        <button
          key={entry.file.value}
          type="button"
          role="treeitem"
          className="file-browser__row file-browser__file"
          style={indent}
          onClick={() => onOpen(entry.file)}
        >
          <span className="file-browser__name">{name.replace(/\.ttl$/i, "")}</span>
          <Contents entry={entry} />
        </button>
      ))}
    </>
  );
}

// What a graph is: the label it declares, its IRI, and its own rdf:type(s) as chips, as the data
// model page's heading shows them. A graph that says nothing about itself has no label of its own.
function Contents({ entry }: { entry: Entry }) {
  const declared = entry.model ?? entry.data ?? entry.plain;
  return (
    <span className="file-browser__model">
      {declared?.title && <span className="file-browser__title">{declared.title}</span>}
      {declared && (
        <span className="file-browser__iri" title={declared.iri.value}>
          {declared.iri.value}
        </span>
      )}
      <GraphTypeChips
        types={typesOf(entry)}
        fallback="named-graph"
        className="file-browser__types"
      />
    </span>
  );
}

// A graph's own rdf:type(s), as the data model page's heading shows them for the graph itself. A
// graph that is a data graph by a link (sh:dataGraph) is one too, and says so on its page.
function typesOf({ model, data, plain }: Entry): GraphType[] {
  const declared = model?.types ?? data?.types ?? plain?.types ?? [];
  if (!data) return declared;
  return declared.some(({ type }) => type.equals(sh("DataGraph")))
    ? declared
    : [...declared, { type: sh("DataGraph") }];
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
