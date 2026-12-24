import type { Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vite-plus/test";
import { ex } from "@/helpers/namespaces.ts";
import { factory } from "@/helpers/factory.ts";
import { select, selectBindings } from "@/helpers/queryEngine.ts";

const graph = ex("graph");

function store() {
  const store = RdfStore.createDefault();
  const node = factory.blankNode("node");
  store.addQuad(factory.quad(ex("a"), ex("has"), node, graph));
  store.addQuad(factory.quad(node, ex("name"), factory.literal("Blank"), graph));
  return { store, node };
}

test("select sees named graphs and returns the store's own blank nodes", async () => {
  const { store: source, node } = store();
  const rows = await select("SELECT ?object WHERE { ?subject ?predicate ?object }", source, {
    subject: ex("a"),
  });
  expect(rows).toHaveLength(1);
  expect(rows[0].object.equals(node)).toBe(true);
});

test("select binds a blank node from the store", async () => {
  const { store: source, node } = store();
  const rows = await select(
    "SELECT ?name WHERE { ?node <http://example.org/name> ?name }",
    source,
    {
      node,
    },
  );
  expect(rows.map((row) => row.name.value)).toEqual(["Blank"]);
});

test("select answers a SELECT DISTINCT over one pattern from every graph, each row once", async () => {
  const source = RdfStore.createDefault();
  for (const each of [graph, ex("other"), factory.defaultGraph()]) {
    source.addQuad(factory.quad(ex("a"), ex("has"), ex("b"), each));
  }
  source.addQuad(factory.quad(ex("c"), ex("has"), ex("b"), graph));
  const pattern = "{ ?s <http://example.org/has> ?o }";
  expect(await select(`SELECT DISTINCT ?s ?o WHERE ${pattern}`, source)).toHaveLength(2);
  expect(await select(`SELECT DISTINCT ?o WHERE ${pattern}`, source)).toHaveLength(1);
  // The store as it is now, not as it was at the first query.
  source.addQuad(factory.quad(ex("d"), ex("has"), ex("b"), graph));
  expect(await select(`SELECT DISTINCT ?s WHERE ${pattern}`, source)).toHaveLength(3);
});

test("selectBindings sees a local store's named graphs", async () => {
  const { store: source } = store();
  const rows = await selectBindings("SELECT DISTINCT ?subject WHERE { ?subject ?p ?o }", {
    kind: "local",
    store: source,
  });
  expect(rows).toHaveLength(2);
});

test("select runs the caller's own functions, on the store's own blank nodes", async () => {
  const { store: source, node } = store();
  const seen: Term[] = [];
  const rows = await select(
    "SELECT (<http://example.org/name-of>(?object) AS ?name) WHERE { ?subject <http://example.org/has> ?object }",
    source,
    {},
    {
      extensionFunctions: {
        "http://example.org/name-of": async ([term]) => {
          seen.push(term);
          return source.getQuads(term, ex("name"))[0].object;
        },
      },
    },
  );
  expect(seen[0].equals(node)).toBe(true);
  expect(rows.map(({ name }) => name.value)).toEqual(["Blank"]);
});
