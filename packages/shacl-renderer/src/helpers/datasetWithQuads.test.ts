import { expect, test } from "vite-plus/test";
import { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { ex } from "@/helpers/namespaces.ts";
import { datasetWithQuads } from "./datasetWithQuads.ts";

const inBase = factory.quad(ex("a"), ex("p"), ex("b"));
const extra = factory.quad(ex("x"), ex("p"), ex("y"));

const view = () => {
  const store = RdfStore.createDefault();
  store.addQuad(inBase);
  return { store, dataset: datasetWithQuads(store.asDataset(), [extra]) };
};

test("datasetWithQuads() matches both the base dataset and the extra quads", () => {
  const { dataset } = view();
  expect(dataset.size).toBe(2);
  expect([...dataset.match(null, ex("p"))]).toEqual([inBase, extra]);
  expect([...dataset.match(ex("x"))]).toEqual([extra]);
  expect(dataset.match(ex("x")).match(null, null, ex("b")).size).toBe(0);
  expect(dataset.has(extra)).toBe(true);
});

test("datasetWithQuads() reads the base dataset live and never writes to it", () => {
  const { store, dataset } = view();
  const later = factory.quad(ex("c"), ex("p"), ex("d"));
  store.addQuad(later);
  expect([...dataset.match(ex("c"))]).toEqual([later]);
  expect(store.getQuads(ex("x"))).toEqual([]);
  expect(() => dataset.add(later)).toThrow();
});

test("datasetWithQuads() gives a triple of any graph once, in the default graph", () => {
  const store = RdfStore.createDefault();
  store.addQuad(inBase);
  for (const graph of [ex("g1"), ex("g2")]) {
    store.addQuad(factory.quad(ex("a"), ex("p"), ex("b"), graph));
    store.addQuad(factory.quad(ex("c"), ex("p"), ex("d"), graph));
  }
  const inNamed = factory.quad(ex("c"), ex("p"), ex("d"));
  const dataset = datasetWithQuads(store.asDataset(), [extra]);

  expect(dataset.size).toBe(3);
  expect([...dataset.match(ex("c"), null, null, factory.defaultGraph())]).toEqual([inNamed]);
  expect(dataset.has(inNamed)).toBe(true);
  expect(dataset.match(null, null, null, ex("g1")).size).toBe(0);
});
