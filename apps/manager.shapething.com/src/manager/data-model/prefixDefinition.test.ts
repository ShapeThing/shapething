import { DataFactory } from "rdf-data-factory";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import type { DataModel } from "./loadDataModel.ts";
import { prefixDefinitions, prefixQuads } from "./prefixDefinition.ts";

const factory = new DataFactory();
const iri = (value: string) => factory.namedNode(`http://example.org/${value}`);
const vann = (name: string) => factory.namedNode(`http://purl.org/vocab/vann/${name}`);
const sh = (name: string) => factory.namedNode(`http://www.w3.org/ns/shacl#${name}`);
const main = iri("main");
const bakery = iri("bakery");

function dataModel(): DataModel {
  const store = RdfStore.createDefault();
  const declare = (graph: typeof main, prefix: string, namespace: string) => {
    const node = factory.blankNode();
    store.addQuad(factory.quad(graph, sh("declare"), node, graph));
    store.addQuad(factory.quad(node, sh("prefix"), factory.literal(prefix), graph));
    store.addQuad(factory.quad(node, sh("namespace"), factory.literal(namespace), graph));
  };
  const own = (graph: typeof main, prefix: string) =>
    store.addQuad(
      factory.quad(graph, vann("preferredNamespacePrefix"), factory.literal(prefix), graph),
    );
  own(main, "main");
  declare(main, "bake", "http://example.org/bakery#");
  declare(main, "tool", "http://example.org/tools#");
  own(bakery, "bake");
  store.addQuad(
    factory.quad(
      bakery,
      vann("preferredNamespaceUri"),
      factory.literal("http://example.org/bakery#"),
      bakery,
    ),
  );
  return {
    dataModelIRI: main,
    store,
    prefixes: {},
    ownPrefixes: {},
    importedGraphIRIs: [bakery],
    cachedGraphIRIs: [],
    unresolvableGraphIRIs: [],
  };
}

const graphs = (prefix: string, namespace: string) =>
  prefixDefinitions(dataModel(), prefix, namespace).map(({ value }) => value);

test("the graph whose own prefix it is goes before one that declares it", () => {
  expect(graphs("bake", "http://example.org/bakery#")).toEqual([bakery.value, main.value]);
  expect(graphs("bake", "http://example.org/bakery")).toEqual([bakery.value, main.value]);
});

test("a declared prefix, and a graph's own without a namespace", () => {
  expect(graphs("tool", "http://example.org/tools#")).toEqual([main.value]);
  expect(graphs("main", "http://example.org/main#")).toEqual([main.value]);
});

test("nothing defines an unknown prefix, or a known one for another namespace", () => {
  expect(graphs("oven", "http://example.org/oven#")).toEqual([]);
  expect(graphs("bake", "http://example.org/else#")).toEqual([]);
});

test("without a namespace, the triples are found by the prefix alone", () => {
  expect(prefixQuads(dataModel(), main, "tool").map(({ predicate }) => predicate.value)).toEqual([
    sh("declare").value,
  ]);
});
