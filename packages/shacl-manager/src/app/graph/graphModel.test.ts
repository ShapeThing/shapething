import { DataFactory } from "rdf-data-factory";
import { expect, test } from "vitest";
import type { TreeNode } from "../../data-model/tree.ts";
import { buildGraphModel } from "./graphModel.ts";
import { relationsFromRows } from "./graphRelations.ts";

const factory = new DataFactory();
const ex = (local: string) => factory.namedNode(`http://example.org/${local}`);
const xsd = (local: string) => factory.namedNode(`http://www.w3.org/2001/XMLSchema#${local}`);
const name = (key: string) => key.replace(/^(NamedNode )?http:\/\/example.org\//, "");

const node = (local: string, kind: TreeNode["kind"], children: TreeNode[] = []): TreeNode => ({
  term: ex(local),
  kind,
  children,
});

// Animal > Dog (twice: also under Pet), DogShape targets Dog; Kennel stands alone.
const trees: TreeNode[][] = [
  [
    node("Animal", "class", [node("Dog", "class", [node("DogShape", "shape")])]),
    node("Pet", "class", [node("Dog", "class")]),
    node("Kennel", "class"),
  ],
];

const relations = relationsFromRows([
  { property: ex("owner"), domain: ex("Dog") },
  { property: ex("owner"), range: ex("Person") },
  { property: ex("kennel"), domain: ex("Dog") },
  { property: ex("kennel"), range: ex("Kennel") },
  { property: ex("formerKennel"), domain: ex("Dog") },
  { property: ex("formerKennel"), range: ex("Kennel") },
  { property: ex("resident"), domain: ex("Kennel") },
  { property: ex("resident"), range: ex("Dog") },
  { property: ex("mother"), domain: ex("Dog") },
  { property: ex("mother"), range: ex("Dog") },
  { property: ex("name"), domain: ex("Animal") },
  { property: ex("name"), range: xsd("string") },
  { property: ex("chip"), shape: ex("DogShape"), datatype: xsd("string") },
]);

test("every node once, the trees' nesting and the properties as few lines", () => {
  const { nodes, edges } = buildGraphModel(trees, relations);
  expect(nodes.map((n) => name(n.key))).toEqual(["Animal", "Dog", "DogShape", "Pet", "Kennel"]);
  expect(
    edges.map((e) => [
      e.kind,
      name(e.from),
      name(e.to),
      e.forward.map((p) => name(p.value)),
      e.backward.map((p) => name(p.value)),
    ]),
  ).toEqual([
    ["subClassOf", "Dog", "Animal", [], []],
    ["targetClass", "DogShape", "Dog", [], []],
    ["subClassOf", "Dog", "Pet", [], []],
    // Dog -> Kennel and Kennel -> Dog: one line.
    [
      "property",
      "Dog",
      "Kennel",
      ["http://example.org/kennel", "http://example.org/formerKennel"].map(name),
      ["resident"],
    ],
  ]);
});

test("literals, self references and hidden targets go in the box", () => {
  const { nodes } = buildGraphModel(trees, relations);
  const attributes = (local: string) =>
    nodes
      .find((n) => name(n.key) === local)!
      .attributes.map((a) => [name(a.property.value), (a.target ?? a.datatype)?.value]);
  expect(attributes("Dog")).toEqual([
    ["owner", "http://example.org/Person"],
    ["mother", "http://example.org/Dog"],
  ]);
  expect(attributes("Animal")).toEqual([["name", xsd("string").value]]);
  expect(attributes("DogShape")).toEqual([["chip", xsd("string").value]]);
});

test("schema.org's includes only where rdfs says nothing", () => {
  expect(
    relationsFromRows([
      { property: ex("p"), domain: ex("A") },
      { property: ex("p"), includedDomain: ex("B") },
      { property: ex("p"), includedRange: ex("C") },
    ]).map((r) => [name(r.subject.value), r.target && name(r.target.value)]),
  ).toEqual([["A", "C"]]);
});
