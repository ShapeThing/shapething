import type { NamedNode, Quad } from "@rdfjs/types";
import { DataFactory, Parser } from "n3";
import { expect, test } from "vitest";
import type { Dataset } from "./dataset.ts";
import { GraphExistsError, renameGraph } from "./graphActions.ts";

const base = "http://example.org/";
const name = (path: string) => DataFactory.namedNode(base + path);

// A dataset in memory, of Turtle by path.
function datasetOf(files: Record<string, string>) {
  const graphs = new Map<string, Quad[]>(
    Object.entries(files).map(([path, turtle]) => [
      base + path,
      new Parser({ baseIRI: base + path }).parse(
        `@prefix sh: <http://www.w3.org/ns/shacl#> . @prefix owl: <http://www.w3.org/2002/07/owl#> . ${turtle}`,
      ),
    ]),
  );
  const saved: string[] = [];
  const dataset = {
    listGraphs: async () => [...graphs.keys()].map((iri) => DataFactory.namedNode(iri)),
    hasGraph: async ({ value }: NamedNode) => graphs.has(value),
    readGraph: async ({ value }: NamedNode) => graphs.get(value) ?? [],
    prefixes: async () => ({}),
    saveGraph: async ({ value }: NamedNode, _before: Quad[], after: Quad[]) => {
      saved.push(value);
      graphs.set(value, after);
    },
    deleteGraph: async ({ value }: NamedNode) => void graphs.delete(value),
  } as unknown as Dataset;
  return { dataset, graphs, saved };
}

const texts = (quads: Quad[] = []) =>
  quads.map(({ subject, object }) => `${subject.value} ${object.value}`);

test("a renamed graph is named by the others as it is now, what is in it stays", async () => {
  const { dataset, graphs, saved } = datasetOf({
    model: "<> a owl:Ontology . <#Soup> a owl:Class .",
    data: "<> owl:imports <model> . <#a> a <model#Soup> .",
    queries: '<#q> sh:select "SELECT * FROM <http://example.org/model> WHERE { ?s a ?o }" .',
    other: "<> owl:imports <model#Soup> .",
  });
  await renameGraph(dataset, name("model"), name("food/model"));
  expect([...graphs.keys()].sort()).toEqual(
    ["data", "food/model", "other", "queries"].map((path) => base + path),
  );
  expect(texts(graphs.get(`${base}food/model`))).toEqual([
    `${base}food/model http://www.w3.org/2002/07/owl#Ontology`,
    `${base}model#Soup http://www.w3.org/2002/07/owl#Class`,
  ]);
  expect(texts(graphs.get(`${base}data`))).toEqual([
    `${base}data ${base}food/model`,
    `${base}data#a ${base}model#Soup`,
  ]);
  expect(texts(graphs.get(`${base}queries`))[0]).toContain(`FROM <${base}food/model>`);
  // One that does not name it is not written.
  expect(saved).not.toContain(`${base}other`);
});

test("not over another graph", async () => {
  const { dataset, graphs } = datasetOf({ a: "<> a owl:Ontology .", b: "<> a owl:Ontology ." });
  await expect(renameGraph(dataset, name("a"), name("b"))).rejects.toThrow(GraphExistsError);
  expect(graphs.size).toBe(2);
});
