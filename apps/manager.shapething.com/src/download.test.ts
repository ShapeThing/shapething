import { strFromU8, unzipSync } from "fflate";
import { DataFactory, Parser } from "n3";
import { expect, test } from "vitest";
import type { Dataset } from "./dataset.ts";
import { graphTurtle, zipDataset, zipPath } from "./download.ts";

const base = "http://example.org/";
const turtle: Record<string, string> = {
  "food/soup":
    '<> <http://a.org/title> "Soup" . <#leek> <http://a.org/in> <>, <#pan>, [ <http://a.org/n> 1 ] .',
  other: "<http://b.org/x> <http://a.org/in> <http://example.org/food/soup#leek> .",
};
const read = (path: string) => new Parser({ baseIRI: base + path }).parse(turtle[path]);
const dataset = {
  extension: ".ttl",
  baseIri: () => base,
  listGraphs: async () => Object.keys(turtle).map((path) => DataFactory.namedNode(base + path)),
  readGraph: async ({ value }: { value: string }) => read(value.slice(base.length)),
  prefixes: async () => ({ a: "http://a.org/" }),
} as unknown as Dataset;

test("a Turtle file for each graph, that says its base IRI and reads the same anywhere", async () => {
  const files = unzipSync(await zipDataset(dataset));
  expect(Object.keys(files)).toEqual(["food/soup.ttl", "other.ttl"]);
  const soup = strFromU8(files["food/soup.ttl"]!);
  expect(soup).toMatch(/^@base <http:\/\/example.org\/food\/soup> \.\n/);
  expect(soup).toContain("<#leek>");
  // Without a base IRI given from outside.
  const named = (quads: ReturnType<typeof read>) =>
    quads
      .map(({ subject, predicate, object }) =>
        [subject, predicate, object].map((term) =>
          term.termType === "BlankNode" ? "_" : term.value,
        ),
      )
      .map(String)
      .sort();
  expect(named(new Parser().parse(soup))).toEqual(named(read("food/soup")));
  expect(strFromU8(files["other.ttl"]!)).toMatch(/^@base <http:\/\/example.org\/other> \./);
});

test("one graph on its own has only absolute IRIs", async () => {
  const soup = await graphTurtle(dataset, DataFactory.namedNode(`${base}food/soup`));
  expect(soup).not.toContain("@base");
  expect(soup).not.toMatch(/<(?!https?:)/);
  expect(soup).toContain("<http://example.org/food/soup#leek>");
  expect(new Parser().parse(soup)).toHaveLength(5);
});

test("a graph that can't be read stops it", async () => {
  const broken = { ...dataset, readGraph: () => Promise.reject(new Error("no")) } as Dataset;
  await expect(zipDataset(broken)).rejects.toThrow("food/soup.ttl: no");
});

test("a path in the zip is a file of its own, in it", () => {
  expect(zipPath("a/b", new Set())).toBe("a/b.ttl");
  expect(zipPath("../../a.ttl", new Set())).toBe("a.ttl");
  expect(zipPath("", new Set())).toBe("graph.ttl");
  expect(zipPath("a/", new Set(["A.ttl"]))).toBe("a-2.ttl");
});
