import type { NamedNode, Quad } from "@rdfjs/types";
import { graphContents, graphRoles, type GraphContents, type LoadGraph } from "./manager/index.tsx";
import { type BCP47, dereferenceUrl, termLabel } from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import { RdfStore } from "rdf-stores";
import { CORS_PROXY_URL } from "./corsProxy.ts";
import type { Repository } from "./git/repository.ts";

// Where the data models of a project live: the files of a folder on this computer, or the named
// graphs of a SPARQL endpoint. Either way a data model is a named graph, named by its path appended
// to the project's base IRI: model.ttl in a folder, or <{base}model> at an endpoint, is
// <{base}model>.
export type Project = {
  kind: "folder" | "sparql";
  // What the project is found again by, in the query string: the folder's name, or the
  // endpoint's stored id.
  id: string;
  name: string;
  // The base IRI the graphs are named by.
  baseIri: () => string;
  // The base IRI the project sets itself, undefined while a folder has none.
  configuredBaseIri: () => string | undefined;
  saveBaseIri: (baseIri: URL) => Promise<void>;
  listGraphs: () => Promise<NamedNode[]>;
  hasGraph: (graph: NamedNode) => Promise<boolean>;
  readGraph: (graph: NamedNode) => Promise<Quad[]>;
  // The prefixes a graph's own source declares.
  prefixes: (graph: NamedNode) => Promise<Record<string, string>>;
  // Writes a graph that was read as before and is now after, declaring `prefixes` too where the
  // source keeps prefixes (a file).
  saveGraph: (
    graph: NamedNode,
    before: Quad[],
    after: Quad[],
    prefixes?: Record<string, string>,
  ) => Promise<void>;
  // What the path of a graph ends on: a folder's files are Turtle files.
  extension: string;
  // Only when the project is a folder that is a git repository.
  repository?: Repository;
};

// The graph was changed elsewhere since it was read.
export class SaveConflictError extends Error {
  constructor() {
    super("The graph was changed elsewhere since it was read.");
    this.name = "SaveConflictError";
  }
}

export const projectParam = ({ kind, id }: Pick<Project, "kind" | "id">) => `${kind}:${id}`;

// A graph and the data model it holds: the subject it declares an owl:Ontology or sh:ShapesGraph,
// or the graph's own name when it declares none. The title is the data model's label as the
// renderer resolves it, the same as the manager shows it. With the data graphs it is linked to.
export type DataModelFile = {
  file: NamedNode;
  iri: NamedNode;
  title?: string;
  dataGraphs: NamedNode[];
};

// A graph that holds data, with the data models (by graph) it is linked to (see graphRoles) and
// what it holds.
export type DataGraphFile = {
  file: NamedNode;
  iri: NamedNode;
  title?: string;
  shapesGraphs: NamedNode[];
  contents: GraphContents;
};

export type ProjectGraphs = {
  models: DataModelFile[];
  dataGraphs: DataGraphFile[];
  // The graphs that declare neither a data model nor a data graph: listed as a graph, with no role.
  plain: PlainGraphFile[];
};

// A graph that got no role: a file that declares no data-model type and is no data graph. Named by
// its own graph name.
export type PlainGraphFile = { file: NamedNode; iri: NamedNode; title?: string };

function titleOf(quads: Quad[], iri: NamedNode) {
  const graph = RdfStore.createDefault();
  for (const quad of quads) graph.addQuad(quad);
  return termLabel({
    term: iri,
    shapesGraph: graph,
    languages: [...navigator.languages] as BCP47[],
  });
}

export async function listProjectGraphs(project: Project): Promise<ProjectGraphs> {
  const files = await project.listGraphs();
  // A graph that can't be read is still listed, opening it shows the error.
  const graphs = await Promise.all(
    files.map(async (file) => ({ file, quads: await project.readGraph(file).catch(() => []) })),
  );
  const quadsOf = new Map(graphs.map(({ file, quads }) => [file.value, quads]));
  // Without anything said about the graph the label would only be the file name again. A graph
  // that declares itself as <> has the file's own name as its IRI, as an endpoint's often does.
  const title = (file: NamedNode, iri: NamedNode) => {
    const quads = quadsOf.get(file.value) ?? [];
    if (iri.equals(file) && !quads.some(({ subject }) => subject.equals(iri))) return undefined;
    try {
      return titleOf(quads, iri);
    } catch {
      // Listed by its file name.
    }
  };
  const roles = graphRoles(graphs);
  const byFile = <T extends { file: NamedNode }>(a: T, b: T) =>
    a.file.value.localeCompare(b.file.value);
  const withRole = new Set(
    [...roles.dataModels, ...roles.dataGraphs].map(({ file }) => file.value),
  );
  return {
    models: roles.dataModels
      .map((model) => ({ ...model, title: title(model.file, model.iri) }))
      .sort(byFile),
    dataGraphs: roles.dataGraphs
      .map((data) => ({
        ...data,
        title: title(data.file, data.iri),
        contents: graphContents(quadsOf.get(data.file.value) ?? []),
      }))
      .sort(byFile),
    // A graph that got no role at all: listed with no role, under its own graph name.
    plain: graphs
      .filter(({ file }) => !withRole.has(file.value))
      .map(({ file }) => ({ file, iri: file, title: title(file, file) }))
      .sort(byFile),
  };
}

// The graph of a path in the project: model.ttl, or model, is <{base}model>.
export const fileGraph = (project: Project, path: string) =>
  DataFactory.namedNode(project.baseIri() + encodeURI(path.replace(/\.ttl$/, "")));

// What the user recognizes a graph by: its path in the project.
export const fileLabel = (file: NamedNode, project: Project) => {
  const base = project.baseIri();
  return file.value.startsWith(base)
    ? `${decodeURI(file.value.slice(base.length))}${project.extension}`
    : file.value;
};

export type DataModelSource = {
  loadGraph: LoadGraph;
  // Writes the data model's own graph back.
  save: (changes: {
    additions: Quad[];
    deletions: Quad[];
    prefixes?: Record<string, string>;
  }) => Promise<void>;
};

// The data model and any import that is a graph in the project come from the project, other
// imports from the web. An import names a data model by its IRI, so the project's graphs are looked
// up by the IRI they declare. What was loaded of the data model is kept, so a save can write the
// whole graph: blank nodes can't be matched for deletion between two reads of the graph.
//
// Each graph is loaded once: the manager starts loading anew on every render that React drops
// before it commits, which would otherwise read every graph again each time.
// A term and a quad as a string, to tell them apart in a set. A quad's graph is left out: all are
// in the data model's own graph.
const termKey = (term: Quad["object"]) =>
  term.termType === "Literal"
    ? `"${term.value}"@${term.language}^^${term.datatype.value}`
    : `${term.termType}:${term.value}`;
const quadKey = ({ subject, predicate, object }: Quad) =>
  `${termKey(subject)} ${termKey(predicate)} ${termKey(object)}`;

export function dataModelSource(
  project: Project,
  model: DataModelFile,
  // The other data models in the project, for imports.
  others: DataModelFile[],
): DataModelSource {
  // What was loaded of the data model's own graph, for a save to write the whole graph from.
  let own: Quad[] = [];

  const fileOf = async (graph: NamedNode) => {
    if (graph.equals(model.iri)) return model.file;
    const other = others.find(({ iri }) => iri.equals(graph));
    if (other) return other.file;
    if (await project.hasGraph(graph)) return graph;
  };

  const read: LoadGraph = async (graph) => {
    const file = await fileOf(graph);
    if (file && (await project.hasGraph(file))) {
      const quads = (await project.readGraph(file)).map((quad) =>
        DataFactory.quad(quad.subject, quad.predicate, quad.object, graph),
      );
      if (graph.equals(model.iri)) own = quads;
      return { quads, prefixes: await project.prefixes(file) };
    }

    // A new data model: its graph is written on the first save.
    if (graph.equals(model.iri)) return { quads: [], prefixes: {} };

    const prefixes = new Map<string, string>();
    const fetched = await dereferenceUrl(new URL(graph.value), new Map(), CORS_PROXY_URL, prefixes);
    return {
      quads: fetched
        .getQuads()
        .map((quad) => DataFactory.quad(quad.subject, quad.predicate, quad.object, graph)),
      prefixes: Object.fromEntries(prefixes),
    };
  };

  const loads = new Map<string, ReturnType<LoadGraph>>();
  const loadGraph: LoadGraph = (graph) => {
    let load = loads.get(graph.value);
    if (!load) {
      load = read(graph);
      loads.set(graph.value, load);
      // A failed load is tried again the next time.
      load.catch(() => loads.delete(graph.value));
    }
    return load;
  };

  // The loaded graph only takes the changes once they are written: a save that failed is tried
  // again from the same graph.
  // Matched by key in plain arrays: a store of a large graph (100k triples) costs more to fill
  // than the whole save otherwise does.
  const save: DataModelSource["save"] = async ({ additions, deletions, prefixes }) => {
    const removed = new Set(deletions.map(quadKey));
    const next = own.filter((quad) => !removed.has(quadKey(quad)));
    const present = new Set(next.map(quadKey));
    for (const quad of additions) {
      const key = quadKey(quad);
      if (present.has(key)) continue;
      present.add(key);
      next.push(quad);
    }
    await project.saveGraph(model.file, own, next, prefixes);
    own = next;
    // Loaded again from what was written.
    loads.delete(model.iri.value);
  };

  return { loadGraph, save };
}
