import type { NamedNode, Quad } from "@rdfjs/types";
import { DataFactory, Parser } from "n3";
import { baseIri, files } from "virtual:example";
import type { Dataset } from "./dataset.ts";

// The dataset in public/example, to try the manager with. It is edited as any other, but only in
// memory: a save replaces a graph here, and a reload of the page brings the files back as they are.
type Graph = { quads: Quad[]; prefixes: Record<string, string> };

// By graph name, outside the dataset: opening the example again finds the edits made to it.
const graphs = new Map<string, Promise<Graph>>();

const graphName = (file: string) => baseIri + encodeURI(file.replace(/\.ttl$/, ""));
// A stylesheet a shape imports (st:cssImport) sits next to the example's files, while its IRI is in
// their base IRI, where nothing is served.
const cssImport = "http://shapething.com/cssImport";
const served = (iri: string) =>
  new URL(
    `${import.meta.env.BASE_URL}example/${iri.slice(baseIri.length)}`,
    globalThis.location.href,
  ).href;

const fileOf = new Map(files.map((file) => [graphName(file), file]));

async function fetchGraph(name: string, file: string): Promise<Graph> {
  const response = await fetch(`${import.meta.env.BASE_URL}example/${encodeURI(file)}`);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`.trim());
  const prefixes: Record<string, string> = {};
  const triples = new Parser({ baseIRI: name }).parse(
    await response.text(),
    null,
    (prefix, namespace) => {
      prefixes[prefix] = namespace.value;
    },
  );
  const graph = DataFactory.namedNode(name);
  return {
    quads: triples.map(({ subject, predicate, object }) =>
      DataFactory.quad(
        subject,
        predicate,
        predicate.value === cssImport && object.value.startsWith(baseIri)
          ? DataFactory.namedNode(served(object.value))
          : object,
        graph,
      ),
    ),
    prefixes,
  };
}

function read({ value: name }: NamedNode): Promise<Graph> {
  let graph = graphs.get(name);
  if (!graph) {
    const file = fileOf.get(name);
    if (!file) return Promise.resolve({ quads: [], prefixes: {} });
    graphs.set(name, (graph = fetchGraph(name, file)));
    // A failed fetch is tried again the next time.
    graph.catch(() => graphs.delete(name));
  }
  return graph;
}

export const exampleDataset = (): Dataset => ({
  kind: "example",
  id: "example",
  name: "Kitchen Atlas",
  configuredName: () => "Kitchen Atlas",
  baseIri: () => baseIri,
  configuredBaseIri: () => baseIri,
  // Not offered: the example's files are written for this one.
  saveSettings: () => Promise.reject(new Error("The settings of the example are fixed.")),
  listGraphs: async () =>
    [...new Set([...fileOf.keys(), ...graphs.keys()])].map((name) => DataFactory.namedNode(name)),
  hasGraph: async ({ value }) => fileOf.has(value) || graphs.has(value),
  readGraph: async (graph) => (await read(graph)).quads,
  prefixes: async (graph) => (await read(graph)).prefixes,
  saveGraph: async (graph, _before, after, prefixes) => {
    const { prefixes: declared } = await read(graph);
    graphs.set(
      graph.value,
      Promise.resolve({ quads: after, prefixes: { ...prefixes, ...declared } }),
    );
  },
  deleteGraph: async ({ value }) => {
    graphs.delete(value);
    fileOf.delete(value);
  },
  extension: ".ttl",
});
