import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import type { CSSProperties } from "react";
import {
  fileLabel,
  type DataGraphFile,
  type DataModelFile,
  type PlainGraphFile,
  type Project,
  type ProjectGraphs,
} from "./project.ts";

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

function entriesOf({ models, dataGraphs, plain }: ProjectGraphs): Entry[] {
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

// The graphs are named by their path in the project, a/b/model.ttl; the tree is rebuilt from
// those.
function buildTree(graphs: ProjectGraphs, project: Project): Directory {
  const root: Directory = { name: project.name, path: "", directories: new Map(), files: [] };
  for (const entry of entriesOf(graphs)) {
    const segments = fileLabel(entry.file, project).split("/");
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

// The file format is no part of a graph's name.
const graphName = (file: NamedNode, project: Project) =>
  fileLabel(file, project).replace(/\.ttl$/i, "");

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
            <Localized id="file-browser-contents" />
          </span>
        </div>
        <DirectoryContents directory={root} depth={0} project={project} onOpen={onOpen} />
      </div>
    </Localized>
  );
}

type DirectoryContentsProps = {
  directory: Directory;
  depth: number;
  project: Project;
  onOpen: (file: NamedNode) => void;
};

function DirectoryContents({ directory, depth, project, onOpen }: DirectoryContentsProps) {
  const indent = { "--depth": depth } as CSSProperties;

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
              <Localized
                id="file-browser-count"
                vars={{ count: count(child), kind: project.kind }}
              />
            </span>
          </summary>
          <div role="group">
            <DirectoryContents
              directory={child}
              depth={depth + 1}
              project={project}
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
          <span className="file-browser__name">
            {entry.model || entry.plain ? <FileIcon /> : <DataIcon />}
            {name.replace(/\.ttl$/i, "")}
          </span>
          <Contents entry={entry} project={project} />
        </button>
      ))}
    </>
  );
}

// What a graph is and holds: its roles, its title or IRI, a data graph's contents, and the graphs
// it is linked to.
function Contents({ entry: { model, data, plain }, project }: { entry: Entry; project: Project }) {
  const declared = model ?? data ?? plain;
  const linked = [...(model?.dataGraphs ?? []), ...(data?.shapesGraphs ?? [])];
  return (
    <span className="file-browser__model">
      {model && (
        <span className="file-browser__role file-browser__role--model">
          <Localized id="file-browser-data-model" />
        </span>
      )}
      {data && (
        <span className="file-browser__role file-browser__role--data">
          <Localized id="file-browser-data" />
        </span>
      )}
      {declared?.title && <span className="file-browser__title">{declared.title}</span>}
      {data && <GraphContentsText data={data} />}
      {declared && !declared.iri.equals(declared.file) && (
        <span className="file-browser__iri" title={declared.iri.value}>
          {declared.iri.value}
        </span>
      )}
      {linked.length > 0 && (
        <span className="file-browser__meta">
          <Localized
            id="file-browser-linked"
            vars={{
              graphs: linked.map((file) => graphName(file, project)).join(", "),
            }}
          />
        </span>
      )}
    </span>
  );
}

// A data graph's size, or its concepts when it is a SKOS thesaurus.
function GraphContentsText({ data }: { data: DataGraphFile }) {
  const { triples, concepts, conceptSchemes } = data.contents;
  return (
    <span className="file-browser__meta">
      {concepts > 0 ? (
        <Localized id="graph-contents-concepts" vars={{ concepts, schemes: conceptSchemes }} />
      ) : (
        <Localized id="graph-contents-triples" vars={{ triples }} />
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
