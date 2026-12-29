import type { NamedNode, Quad, Term } from "@rdfjs/types";
import {
  graphDependencies,
  graphIcon,
  graphRoles,
  isMetadataGraph,
  datasetTitle,
  declaredVisualisations,
  dcatDataset,
  type GraphDependency,
  type LoadGraph,
  type QueryResult,
} from "./manager/index.tsx";
import { type BCP47, dereferenceUrl, rdf, termLabel } from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import { RdfStore } from "rdf-stores";
import { CORS_PROXY_URL } from "./corsProxy.ts";
import type { Repository } from "./git/repository.ts";

// Where the data models of a dataset live: the files of a folder on this computer, the named graphs
// of a SPARQL endpoint, or the built-in example, edited in memory. Either way a data model is a
// named graph, named by its path appended to the dataset's base IRI: model.ttl in a folder, or
// <{base}model> at an endpoint, is <{base}model>.
export type Dataset = {
  kind: "folder" | "sparql" | "example";
  // What the dataset is found again by, in the query string: the folder's name, or the
  // endpoint's stored id.
  id: string;
  // What people call it: the name in its settings, else a folder's name on disk.
  readonly name: string;
  // The name its settings give, undefined for a folder without one.
  configuredName: () => string | undefined;
  // The base IRI the graphs are named by.
  baseIri: () => string;
  // The base IRI the dataset sets itself, undefined while a folder has none.
  configuredBaseIri: () => string | undefined;
  saveSettings: (settings: { name?: string; baseIri: URL }) => Promise<void>;
  listGraphs: () => Promise<NamedNode[]>;
  hasGraph: (graph: NamedNode) => Promise<boolean>;
  readGraph: (graph: NamedNode) => Promise<Quad[]>;
  // Runs a SELECT or CONSTRUCT query over its graphs, for a dataset that answers queries itself (see queryDataset).
  query?: (query: string, languages: BCP47[]) => Promise<QueryResult>;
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
  // For good: a folder's file is removed, an endpoint's graph dropped.
  deleteGraph: (graph: NamedNode) => Promise<void>;
  // What the path of a graph ends on: a folder's files are Turtle files.
  extension: string;
  // Only when the dataset is a folder that is a git repository.
  repository?: Repository;
};

// The graph was changed elsewhere since it was read.
export class SaveConflictError extends Error {
  constructor() {
    super("The graph was changed elsewhere since it was read.");
    this.name = "SaveConflictError";
  }
}

export const datasetParam = ({ kind, id }: Pick<Dataset, "kind" | "id">) =>
  kind === "example" ? kind : `${kind}:${id}`;

// A graph's own rdf:type, as the manager shows it on the graph's page: the term, and the label the
// graph itself gives it (its rdfs:label, else its local name, humanized). `metadata`: the
// dcat:Dataset of the dataset's own metadata, which is a kind of graph; any other is just a type.
export type GraphType = { type: NamedNode; label?: string; metadata?: boolean };

// A graph and the data model it holds: the subject it declares an owl:Ontology or sh:ShapesGraph,
// or the graph's own name when it declares none. The title is the data model's label as the
// renderer resolves it, the same as the manager shows it. With the data graphs it is linked to.
export type DataModelFile = {
  file: NamedNode;
  iri: NamedNode;
  title?: string;
  // The icon it gives itself, see graphIcon.
  icon?: string;
  types: GraphType[];
  // How many things it holds, see countThings.
  things: number;
  dataGraphs: NamedNode[];
};

// A graph that holds data, with the data models (by graph) it is linked to (see graphRoles).
export type DataGraphFile = {
  file: NamedNode;
  iri: NamedNode;
  title?: string;
  // The icon it gives itself, see graphIcon.
  icon?: string;
  types: GraphType[];
  // How many things it holds, see countThings.
  things: number;
  shapesGraphs: NamedNode[];
};

// The graph that describes the dataset itself, which its page shows and edits: named by the dataset,
// with what it says.
export type MetadataFile = PlainGraphFile & { quads: Quad[] };

export type DatasetGraphs = {
  models: DataModelFile[];
  dataGraphs: DataGraphFile[];
  // The graphs that describe the dataset itself, by its base IRI (isMetadataGraph); one, normally.
  metadata: MetadataFile[];
  // The graphs that declare neither a data model nor a data graph: listed as a graph, with no role.
  plain: PlainGraphFile[];
  // Which graphs import or refer to which.
  dependencies: GraphDependency[];
};

// A graph that got no role: a file that declares no data-model type and is no data graph. Named by
// its own graph name, or the IRI a graph of saved queries declares. Or the dataset's metadata, named
// by the dataset.
export type PlainGraphFile = {
  file: NamedNode;
  iri: NamedNode;
  title?: string;
  // The icon it gives itself, see graphIcon.
  icon?: string;
  types: GraphType[];
  // How many things it holds, see countThings.
  things: number;
};

// What a graph's own source says about the IRI it declares: its label, and the labels of its
// rdf:type(s) - the type chips the manager shows on the graph's page.
function selfDescription(
  quads: Quad[],
  iri: NamedNode,
  languages: BCP47[],
): { title?: string; types: GraphType[] } {
  const graph = RdfStore.createDefault();
  for (const quad of quads) graph.addQuad(quad);
  const label = (term: NamedNode) => {
    try {
      return termLabel({ term, shapesGraph: graph, languages });
    } catch {
      // A graph that can't be read is still listed, by its file name.
    }
  };
  const types = new Map<string, NamedNode>();
  for (const { subject, predicate, object } of quads) {
    if (subject.equals(iri) && predicate.equals(rdf("type")) && object.termType === "NamedNode") {
      types.set(object.value, object);
    }
  }
  return {
    title: label(iri),
    types: [...types.values()].map((type) => ({ type, label: label(type) })),
  };
}

// The things a graph holds: its named resources with a type, such as classes, shapes or recipes. Not
// the graph itself, nor the blank nodes that are only part of another thing. When none has a type, such
// as in a graph of only names, every named resource it says something about.
function countThings(quads: Quad[], ...graph: NamedNode[]): number {
  const subjects = new Set<string>();
  const things = new Set<string>();
  for (const { subject, predicate } of quads) {
    if (subject.termType !== "NamedNode" || graph.some((iri) => iri.equals(subject))) continue;
    subjects.add(subject.value);
    if (predicate.equals(rdf("type"))) things.add(subject.value);
  }
  return things.size || subjects.size;
}

// `languages`: those of the titles and labels, most preferred first.
export async function listDatasetGraphs(
  dataset: Dataset,
  languages: BCP47[],
): Promise<DatasetGraphs> {
  const files = await dataset.listGraphs();
  // A graph that can't be read is still listed, opening it shows the error.
  const graphs = await Promise.all(
    files.map(async (file) => ({ file, quads: await dataset.readGraph(file).catch(() => []) })),
  );
  const quadsOf = new Map(graphs.map(({ file, quads }) => [file.value, quads]));
  // Without anything said about the graph the label would only be the file name again. A graph
  // that declares itself as <> has the file's own name as its IRI, as an endpoint's often does.
  const describe = (file: NamedNode, iri: NamedNode) => {
    const quads = quadsOf.get(file.value) ?? [];
    const { title, types } = selfDescription(quads, iri, languages);
    return {
      title:
        iri.equals(file) && !quads.some(({ subject }) => subject.equals(iri)) ? undefined : title,
      icon: graphIcon(quads, iri),
      types,
      things: countThings(quads, file, iri),
    };
  };
  const roles = graphRoles(graphs);
  const byFile = <T extends { file: NamedNode }>(a: T, b: T) =>
    a.file.value.localeCompare(b.file.value);
  const withRole = new Set(
    [...roles.dataModels, ...roles.dataGraphs].map(({ file }) => file.value),
  );
  const baseIri = DataFactory.namedNode(dataset.baseIri());
  const withoutRole = graphs.filter(({ file }) => !withRole.has(file.value));
  const isMetadata = ({ quads }: { quads: Quad[] }) => isMetadataGraph(quads, baseIri.value);
  return {
    models: roles.dataModels
      .map((model) => ({ ...model, ...describe(model.file, model.iri) }))
      .sort(byFile),
    dataGraphs: roles.dataGraphs
      .map((data) => ({ ...data, ...describe(data.file, data.iri) }))
      .sort(byFile),
    metadata: withoutRole
      .filter(isMetadata)
      .map(({ file, quads }) => {
        const { types, ...described } = describe(file, baseIri);
        return {
          file,
          iri: baseIri,
          quads,
          ...described,
          title: datasetTitle(quads, baseIri, languages),
          types: types.map((type) => ({ ...type, metadata: type.type.equals(dcatDataset) })),
        };
      })
      .sort(byFile),
    // A graph that got no role at all: listed with no role.
    plain: withoutRole
      .filter((graph) => !isMetadata(graph))
      .map(({ file, quads }) => {
        const iri = declaredVisualisations(quads) ?? file;
        return { file, iri, ...describe(file, iri) };
      })
      .sort(byFile),
    dependencies: graphDependencies(graphs),
  };
}

// The graph of a path in the dataset: model.ttl, or model, is <{base}model>.
export const fileGraph = (dataset: Dataset, path: string) =>
  DataFactory.namedNode(dataset.baseIri() + encodeURI(path.replace(/\.ttl$/, "")));

// What the user recognizes a graph by: its path in the dataset.
export const fileLabel = (file: NamedNode, dataset: Dataset) => {
  const base = dataset.baseIri();
  return file.value.startsWith(base)
    ? `${decodeURI(file.value.slice(base.length))}${dataset.extension}`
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

// The data model and any import that is a graph in the dataset come from the dataset, other
// imports from the web. An import names a data model by its IRI, so the dataset's graphs are looked
// up by the IRI they declare. What was loaded of the data model is kept, so a save can write the
// whole graph: blank nodes can't be matched for deletion between two reads of the graph.
//
// Each graph is loaded once: the manager starts loading anew on every render that React drops
// before it commits, which would otherwise read every graph again each time.
// A term and a quad as a string, to tell them apart in a set. A quad's graph is left out: all are
// in the data model's own graph.
// A triple term by the terms in it: its own value is empty.
const termKey = (term: Term): string =>
  term.termType === "Literal"
    ? `"${term.value}"@${term.language}^^${term.datatype.value}`
    : term.termType === "Quad"
      ? `<<${termKey(term.subject)} ${termKey(term.predicate)} ${termKey(term.object)}>>`
      : `${term.termType}:${term.value}`;
const quadKey = ({ subject, predicate, object }: Quad) =>
  `${termKey(subject)} ${termKey(predicate)} ${termKey(object)}`;

export function dataModelSource(
  dataset: Dataset,
  model: DataModelFile,
  // The other data models in the dataset, for imports.
  others: DataModelFile[],
): DataModelSource {
  // What was loaded of the data model's own graph, for a save to write the whole graph from.
  let own: Quad[] = [];

  const fileOf = async (graph: NamedNode) => {
    if (graph.equals(model.iri)) return model.file;
    const other = others.find(({ iri }) => iri.equals(graph));
    if (other) return other.file;
    if (await dataset.hasGraph(graph)) return graph;
  };

  const read: LoadGraph = async (graph) => {
    const file = await fileOf(graph);
    if (file && (await dataset.hasGraph(file))) {
      const quads = (await dataset.readGraph(file)).map((quad) =>
        DataFactory.quad(quad.subject, quad.predicate, quad.object, graph),
      );
      if (graph.equals(model.iri)) own = quads;
      return { quads, prefixes: await dataset.prefixes(file) };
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
    await dataset.saveGraph(model.file, own, next, prefixes);
    own = next;
    // Loaded again from what was written.
    loads.delete(model.iri.value);
  };

  // The dataset's own graphs change, by a save here or underneath: only what comes from the web is
  // kept in the manager's import cache.
  loadGraph.uncached = async (graph) => !!(await fileOf(graph));

  return { loadGraph, save };
}
