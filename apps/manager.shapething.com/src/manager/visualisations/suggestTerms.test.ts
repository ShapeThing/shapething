import { readdirSync, readFileSync } from "node:fs";
import type { Literal } from "@rdfjs/types";
import { select } from "@shapething/shacl-renderer";
import type { SuggestRequest } from "@shapething/sparql-editor";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { describe, expect, test } from "vitest";
import { resultVariables } from "../data-model/selectClause.ts";
import type { RunQuery } from "./runQuery.ts";
import { suggestAt } from "./suggestAtEndpoint.ts";
import { suggestFrom } from "./suggestTerms.ts";

const folder = new URL("../../../public/example/", import.meta.url);
const base = "http://demo.manager.shapething.com/";
const ka = `${base}model/kitchen#`;
const type = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";

const store = RdfStore.createDefault();
for (const file of readdirSync(folder, { recursive: true, encoding: "utf8" })) {
  if (!file.endsWith(".ttl")) continue;
  const name = base + file.replaceAll("\\", "/").slice(0, -".ttl".length);
  const quads = new Parser({ baseIRI: name }).parse(readFileSync(new URL(file, folder), "utf8"));
  for (const { subject, predicate, object } of quads) {
    store.addQuad(DataFactory.quad(subject, predicate, object, DataFactory.namedNode(name)));
  }
}

const runQuery: RunQuery = async (query) => {
  const rows = await select(query, store);
  return { variables: resultVariables(query, rows), rows, describe: async () => store };
};

const request = (more: Partial<SuggestRequest>): SuggestRequest => ({
  position: "subject",
  text: "",
  about: { types: [], properties: [], objectOf: [] },
  signal: new AbortController().signal,
  ...more,
});
const about = (more: Partial<SuggestRequest["about"]>) => ({
  types: [],
  properties: [],
  objectOf: [],
  ...more,
});
const recipes = about({ types: [`${ka}Recipe`] });

describe.each([
  ["a store", suggestFrom(store)],
  ["an endpoint", suggestAt(runQuery)],
])("from %s", (_, suggest) => {
  const values = async (more: Partial<SuggestRequest>) =>
    (await suggest(request(more), ["en"])).map(({ term }) => term.value);

  test("the properties of the subject's class", async () => {
    const properties = await values({ position: "predicate", about: recipes });
    expect(properties).toContain(`${ka}cuisine`);
    expect(properties).not.toContain(`${ka}seats`);
  });

  test("the properties of what a property leads to", async () => {
    const properties = await values({
      position: "predicate",
      about: about({ objectOf: [`${ka}cuisine`] }),
    });
    expect(properties.length).toBeGreaterThan(0);
    expect(properties).not.toContain(`${ka}cuisine`);
  });

  test("the classes, by name", async () => {
    expect((await values({ position: "value", predicate: type, text: "rest" }))[0]).toBe(
      `${ka}Restaurant`,
    );
  });

  test("the values of a property, by their name", async () => {
    const [japanese] = await suggest(
      request({
        position: "value",
        predicate: `${ka}cuisine`,
        about: recipes,
        text: "japan",
      }),
      ["nl"],
    );
    expect(japanese).toMatchObject({ label: "Japans", count: 2 });
    expect(japanese!.term.value).toBe(`${base}id/cuisine/japanese`);
  });

  test("things by their name, within the namespace that is typed", async () => {
    const namespace = `${base}id/recipe/`;
    const found = await values({ namespace, text: "a" });
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((iri) => iri.startsWith(namespace))).toBe(true);
  });

  test("only within the graphs of the pattern", async () => {
    const graphs = [`${base}restaurants/chefs/chefs`];
    expect(await values({ position: "value", predicate: type, graphs, text: "chef" })).toContain(
      `${ka}Chef`,
    );
    expect(await values({ position: "predicate", graphs })).not.toContain(`${ka}energyPerServing`);
  });

  test("literals, once a quote is typed", async () => {
    const found = await suggest(
      request({
        position: "value",
        predicate: "https://schema.org/addressLocality",
        literal: true,
      }),
      ["en"],
    );
    expect(found.length).toBeGreaterThan(0);
    expect(found.every(({ term }) => (term as Literal).termType === "Literal")).toBe(true);
  });
});
