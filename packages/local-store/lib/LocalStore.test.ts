import { QueryEngine } from "@comunica/query-sparql";
import factory from "@rdfjs/data-model";
import type { Quad, Stream, Term } from "@rdfjs/types";
import type EventEmitter from "events";
import { beforeEach, expect, test, vi } from "vitest";
import { LocalStore } from "./LocalStore.ts";

// Remembering the mounted folder needs IndexedDB, which Node does not have.
vi.mock("idb-keyval", () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
}));

type Folder = Map<string, Folder | { contents: string }>;

/**
 * Just enough of the File System Access API for LocalStore, kept in memory.
 */
const fileHandle = (folder: Folder, name: string) => ({
  kind: "file" as const,
  name,
  getFile: async () => ({ text: async () => (folder.get(name) as { contents: string }).contents }),
  createWritable: async () => {
    let contents = "";
    return {
      write: async (text: string) => void (contents += text),
      close: async () => void folder.set(name, { contents }),
    };
  },
  remove: async () => void folder.delete(name),
});

const directoryHandle = (folder: Folder, name = "folder"): FileSystemDirectoryHandle =>
  ({
    kind: "directory",
    name,
    async *values() {
      for (const [entryName, entry] of folder) {
        yield entry instanceof Map
          ? directoryHandle(entry, entryName)
          : fileHandle(folder, entryName);
      }
    },
    async getDirectoryHandle(entryName: string, options?: { create?: boolean }) {
      let entry = folder.get(entryName);
      if (!entry && options?.create) folder.set(entryName, (entry = new Map()));
      if (!(entry instanceof Map)) throw new DOMException("Not found", "NotFoundError");
      return directoryHandle(entry, entryName);
    },
    async getFileHandle(entryName: string, options?: { create?: boolean }) {
      let entry = folder.get(entryName);
      if (!entry && options?.create) folder.set(entryName, (entry = { contents: "" }));
      if (!entry || entry instanceof Map) throw new DOMException("Not found", "NotFoundError");
      return fileHandle(folder, entryName);
    },
    async removeEntry(entryName: string) {
      if (!folder.delete(entryName)) throw new DOMException("Not found", "NotFoundError");
    },
  }) as unknown as FileSystemDirectoryHandle;

const base = "https://example.org/";
const schema = (name: string) => factory.namedNode(`https://schema.org/${name}`);
const graph = (name: string) => factory.namedNode(`${base}${name}`);

let folder: Folder;
let store: LocalStore;

beforeEach(async () => {
  folder = new Map<string, Folder | { contents: string }>([
    [
      "ada.ttl",
      { contents: `<> <https://schema.org/name> "Ada" ; <https://schema.org/knows> <charles> .` },
    ],
    ["charles.ttl", { contents: `<> <https://schema.org/name> "Charles" .` }],
    ["notes", new Map([["empty.ttl", { contents: "" }]])],
  ]);
  globalThis.showDirectoryPicker = (async () =>
    directoryHandle(folder)) as unknown as typeof globalThis.showDirectoryPicker;
  store = new LocalStore({ baseUri: new URL(base) });
  await store.mount();
});

// The readable-streams LocalStore returns are async iterable, their types just do not say so.
const toArray = async <T>(stream: Stream<Quad> | EventEmitter): Promise<T[]> => {
  const items: T[] = [];
  for await (const item of stream as unknown as AsyncIterable<T>) items.push(item);
  return items;
};

const values = (terms: Term[][]) =>
  terms.map((row) => row.map((term) => term.value).join(" ")).sort();

test("matches over all graphs and within one graph", async () => {
  const names = await toArray<Quad>(store.match(null, schema("name")));
  expect(names.map((quad) => `${quad.graph.value} ${quad.object.value}`).sort()).toEqual([
    `${base}ada Ada`,
    `${base}charles Charles`,
  ]);

  const ada = await toArray<Quad>(store.match(null, null, null, graph("ada")));
  expect(ada.length).toBe(2);
  expect(store.countQuads(null, null, null, graph("ada"))).toBe(2);
});

test("an empty file is read once and holds nothing", async () => {
  expect(await toArray(store.match(null, null, null, graph("notes/empty")))).toEqual([]);
  expect(await toArray(store.match(null, null, null, graph("notes/empty")))).toEqual([]);
});

test("distinct terms list the graphs from the file names and others from the parsed files", async () => {
  expect(values(await toArray<Term[]>(store.matchDistinctTerms(["graph"])))).toEqual([
    `${base}ada`,
    `${base}charles`,
    `${base}notes/empty`,
  ]);

  const subjectsAndNames = await toArray<Term[]>(
    store.matchDistinctTerms(["subject", "object"], [undefined, schema("name")]),
  );
  expect(values(subjectsAndNames)).toEqual([`${base}ada Ada`, `${base}charles Charles`]);
  expect(store.countDistinctTerms(["subject", "object"], [undefined, schema("name")])).toBe(2);
});

test("SELECT DISTINCT through Comunica lists the graphs from the file names", async () => {
  const bindings = await new QueryEngine()
    .queryBindings("select distinct ?g where { graph ?g { ?s ?p ?o } }", { sources: [store] })
    .then((response) => response.toArray());
  // The empty file shows the files were not parsed.
  expect(bindings.map((binding) => binding.get("g")?.value).sort()).toEqual([
    `${base}ada`,
    `${base}charles`,
    `${base}notes/empty`,
  ]);
});

test("updating a graph writes the file and is seen by the next match", async () => {
  await toArray(store.match(null, null, null, graph("ada")));
  await store.updateGraph(graph("ada"), {
    deletions: [factory.quad(graph("ada"), schema("name"), factory.literal("Ada"))],
    insertions: [factory.quad(graph("ada"), schema("name"), factory.literal("Ada Lovelace"))],
  });

  const names = await toArray<Quad>(store.match(graph("ada"), schema("name")));
  expect(names.map((quad) => quad.object.value)).toEqual(["Ada Lovelace"]);
  expect((folder.get("ada.ttl") as { contents: string }).contents).toContain("Ada Lovelace");
});

test("removeMatches removes the matching quads from their files", async () => {
  await toArray(store.match());
  await new Promise((resolve, reject) =>
    store.removeMatches(null, schema("name")).on("end", resolve).on("error", reject),
  );
  expect(await toArray(store.match(null, schema("name")))).toEqual([]);
  expect((await toArray<Quad>(store.match(null, schema("knows")))).length).toBe(1);
});

test("deleting a graph removes its file and its cached quads", async () => {
  await toArray(store.match(null, null, null, graph("charles")));
  await new Promise((resolve, reject) =>
    store.deleteGraph(graph("charles")).on("end", resolve).on("error", reject),
  );
  expect(folder.has("charles.ttl")).toBe(false);
  expect(await toArray(store.match(null, null, null, graph("charles")))).toEqual([]);
});

test("counts over all graphs, so Comunica can order its joins", async () => {
  // Nothing parsed yet: nothing known.
  expect(store.countQuads(null, schema("name"))).toBe(1);

  // One of three files parsed: extrapolated.
  await toArray(store.match(null, null, null, graph("ada")));
  expect(store.countQuads(null, schema("name"))).toBe(3);

  // Everything parsed: exact.
  await toArray(store.match());
  expect(store.countQuads(null, schema("name"))).toBe(2);
  expect(store.countQuads(null, schema("knows"))).toBe(1);
});

test("a file name that only looks like hex is a graph under the base IRI", async () => {
  const hexIri = "https://elsewhere.example/people";
  const hexName = [...new TextEncoder().encode(hexIri)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  folder.set("10.ttl", { contents: `<> <https://schema.org/name> "Ten" .` });
  folder.set("cafe.ttl", { contents: `<> <https://schema.org/name> "Cafe" .` });
  folder.set(`${hexName}.ttl`, { contents: `<${hexIri}> <https://schema.org/name> "Elsewhere" .` });
  (folder.get("notes") as Folder).set("2024.ttl", {
    contents: `<> <https://schema.org/name> "Notes" .`,
  });

  const graphs = values(await toArray<Term[]>(store.matchDistinctTerms(["graph"])));
  expect(graphs).toEqual(
    [
      `${base}10`,
      `${base}ada`,
      `${base}cafe`,
      `${base}charles`,
      `${base}notes/2024`,
      `${base}notes/empty`,
      hexIri,
    ].sort(),
  );
  const ten = await toArray<Quad>(store.match(null, schema("name"), null, graph("10")));
  expect(ten.map((quad) => quad.object.value)).toEqual(["Ten"]);
  const elsewhere = await toArray<Quad>(
    store.match(null, schema("name"), null, factory.namedNode(hexIri)),
  );
  expect(elsewhere.map((quad) => quad.object.value)).toEqual(["Elsewhere"]);
});

test("files that are not graphs are written, read and removed by their path", async () => {
  expect(await store.hasFile("photos/ada.jpg")).toBe(false);
  expect(await store.readFile("photos/ada.jpg")).toBeUndefined();
  await store.writeFile("photos/ada.jpg", "jpeg");
  expect(await store.hasFile("photos/ada.jpg")).toBe(true);
  expect(await (await store.readFile("photos/ada.jpg"))!.text()).toBe("jpeg");
  await store.removeFile("photos/ada.jpg");
  expect(await store.hasFile("photos/ada.jpg")).toBe(false);
  // Removing what is not there, also in a folder that is not there, is nothing.
  await store.removeFile("photos/ada.jpg");
  await store.removeFile("elsewhere/ada.jpg");
});

test("a .ttl file written or removed by its path is seen by the next match", async () => {
  expect(await toArray(store.match(null, null, null, graph("babbage")))).toEqual([]);
  await store.writeFile("babbage.ttl", `<> <https://schema.org/name> "Babbage" .`);
  const names = await toArray<Quad>(store.match(null, schema("name"), null, graph("babbage")));
  expect(names.map((quad) => quad.object.value)).toEqual(["Babbage"]);
  await store.writeFile("babbage.ttl", `<> <https://schema.org/name> "Charles Babbage" .`);
  const renamed = await toArray<Quad>(store.match(null, schema("name"), null, graph("babbage")));
  expect(renamed.map((quad) => quad.object.value)).toEqual(["Charles Babbage"]);
  await store.removeFile("babbage.ttl");
  expect(await toArray(store.match(null, null, null, graph("babbage")))).toEqual([]);
  const all = await toArray<Quad>(store.match(null, schema("name")));
  expect(all.map((quad) => quad.object.value).sort()).toEqual(["Ada", "Charles"]);
});

test("only paths inside the folder are files", async () => {
  await expect(store.readFile("../outside.txt")).rejects.toThrow("Not a path in the folder");
  await expect(store.writeFile("notes/../../x", "")).rejects.toThrow("Not a path in the folder");
  await expect(store.removeFile("")).rejects.toThrow("Not a path in the folder");
});

test("a file's IRI is its path under the base IRI, and back", () => {
  expect(store.fileIri("photos/ada lovelace.jpg")).toBe(`${base}photos/ada%20lovelace.jpg`);
  expect(store.filePath(`${base}photos/ada%20lovelace.jpg`)).toBe("photos/ada lovelace.jpg");
  expect(store.filePath("https://elsewhere.org/ada.jpg")).toBeUndefined();
  expect(store.filePath(base)).toBeUndefined();
});

test("saves settings to .config, keeping the others and removing the undefined ones", async () => {
  await store.saveConfig({ name: "Example", baseIri: "https://example.com/def/" });
  expect(store.getBaseUri().toString()).toBe("https://example.com/def/");

  await store.saveBaseUri(new URL("https://example.com/other/"));
  expect(await store.loadConfig()).toEqual({
    name: "Example",
    baseIri: "https://example.com/other/",
  });

  await store.saveConfig({ name: undefined });
  expect(await store.loadConfig()).toEqual({ baseIri: "https://example.com/other/" });
});
