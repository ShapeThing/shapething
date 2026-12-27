import { Parser } from "n3";
import { expect, test } from "vitest";
import { factory } from "./rdf.ts";
import { graphIcon } from "./graphIcon.ts";

const graph = factory.namedNode("http://example.org/graph");
const iconOf = (turtle: string) =>
  graphIcon(
    new Parser({ baseIRI: graph.value }).parse(`@prefix st: <http://shapething.com/>. ${turtle}`),
    graph,
  );

test("a graph's own icon", () => {
  expect(iconOf('<> st:icon "mdi:chef-hat"^^<https://iconify.design> .')).toBe("mdi:chef-hat");
});

test("not the icon of something in the graph", () => {
  expect(iconOf('<#group> st:icon "mdi:chef-hat"^^<https://iconify.design> .')).toBeUndefined();
});

test("only the name of an Iconify icon", () => {
  expect(iconOf('<> st:icon "mdi:chef-hat" .')).toBeUndefined();
  expect(iconOf('<> st:icon "x) url(y"^^<https://iconify.design> .')).toBeUndefined();
});
