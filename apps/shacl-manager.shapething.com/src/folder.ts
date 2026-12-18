import type { NamedNode, Quad } from "@rdfjs/types";
import { LocalStore } from "@shapething/localstore";
import { Parser } from "n3";
import { Repository } from "./git/repository.ts";
import type { Project } from "./project.ts";

// The files of a folder are graphs named after their path, appended to the folder's base IRI:
// model.ttl is <{base}model>. The base IRI is kept in the folder's .config; until one is set the
// graphs are named <file:///{folder}/model>, a name that only finds the file again.
const folderBase = (folder: string) => `file:///${encodeURIComponent(folder)}/`;

export const foldersSupported = typeof globalThis.showDirectoryPicker === "function";

// The folders the browser keeps a connection to.
export const listFolders = (): Promise<string[]> =>
  foldersSupported ? LocalStore.listMounts().catch(() => []) : Promise.resolve([]);

// Only the connection is forgotten, the folder on disk stays as it is.
export async function forgetFolder(name: string) {
  await LocalStore.removeMount(name);
  rememberBaseIri(name);
}

// Mounts a folder that was connected before (by name) or asks for a new one. Reading and writing
// a folder needs permission, given again on every visit unless the browser remembers it: with
// `interactive` it is asked for, which only works right after a click.
export async function openFolder(
  name: string | undefined,
  { interactive }: { interactive: boolean },
): Promise<Project | undefined> {
  const store = new LocalStore({ baseUri: new URL("file:///") });
  await store.mount(name);
  const handle = store.getDirectoryHandle();
  if (!handle || !(await store.requestPermission({ interactive }))) return undefined;

  store.setBaseUri(new URL(folderBase(handle.name)));
  // The .config could not be read while mounting when permission was only given just now.
  await store.loadConfig();

  return {
    kind: "folder",
    id: handle.name,
    name: handle.name,
    baseIri: () => store.getBaseUri().toString(),
    configuredBaseIri: () => store.getConfiguredBaseUri()?.toString(),
    saveBaseIri: (baseIri) => store.saveBaseUri(baseIri),
    listGraphs: async () => {
      const graphs: NamedNode[] = [];
      for await (const graph of store.getNamedGraphs()) {
        if (graph.termType === "NamedNode") graphs.push(graph);
      }
      return graphs;
    },
    hasGraph: (graph) => hasGraph(store, graph),
    readGraph: (graph) => readGraph(store, graph),
    prefixes: (graph) => filePrefixes(store, graph),
    // The whole file is written again, its prefixes kept and the given ones added.
    saveGraph: (graph, _before, after, prefixes) => store.replaceGraph(graph, after, prefixes),
    extension: ".ttl",
    repository: await Repository.open(handle),
  };
}

async function hasGraph(store: LocalStore, graph: NamedNode) {
  for await (const _ of store.getNamedGraphs([graph])) return true;
  return false;
}

async function readGraph(store: LocalStore, graph: NamedNode): Promise<Quad[]> {
  const quads: Quad[] = [];
  // The stream is async iterable, the RDF/JS Stream type just does not say so.
  for await (const quad of store.match(null, null, null, graph) as unknown as AsyncIterable<Quad>) {
    quads.push(quad);
  }
  return quads;
}

// The prefixes a file declares itself. The store's own map has those of every file it read, so
// two files that each declare ":" would get one another's.
async function filePrefixes(store: LocalStore, file: NamedNode): Promise<Record<string, string>> {
  const path = store.filePath(file.value);
  // A graph is named by its file without the .ttl.
  const contents = path && (await (await store.readFile(`${path}.ttl`))?.text());
  if (!contents) return {};
  const prefixes: Record<string, string> = {};
  try {
    new Parser({ baseIRI: file.value }).parse(
      contents,
      () => {},
      (prefix, namespace) => {
        prefixes[prefix] = namespace.value;
      },
    );
  } catch {
    // Kept: the prefixes declared before what could not be parsed.
  }
  return prefixes;
}

// The base IRI of each folder as it was last opened, by folder name, for the start screen: reading a
// folder's .config needs permission, which is only asked for when the folder is opened.
const BASE_IRIS_KEY = "shacl-manager:base-iris";

export const rememberedBaseIris = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(BASE_IRIS_KEY) ?? "{}");
  } catch {
    return {};
  }
};

// Without a base IRI the folder is forgotten.
export function rememberBaseIri(folder: string, baseIri?: string) {
  const { [folder]: _, ...others } = rememberedBaseIris();
  localStorage.setItem(
    BASE_IRIS_KEY,
    JSON.stringify(baseIri ? { ...others, [folder]: baseIri } : others),
  );
}
