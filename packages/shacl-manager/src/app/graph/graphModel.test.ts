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

// Every property is in its box, also one drawn as a line (kennel, formerKennel, resident).
test("every property goes in the box", () => {
  const { nodes } = buildGraphModel(trees, relations);
  const attributes = (local: string) =>
    nodes
      .find((n) => name(n.key) === local)!
      .attributes.map((a) => [name(a.property.value), (a.target ?? a.datatype)?.value]);
  expect(attributes("Dog")).toEqual([
    ["owner", "http://example.org/Person"],
    ["kennel", "http://example.org/Kennel"],
    ["formerKennel", "http://example.org/Kennel"],
    ["mother", "http://example.org/Dog"],
  ]);
  expect(attributes("Kennel")).toEqual([["resident", "http://example.org/Dog"]]);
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

test("an anonymous class has dotted lines to the classes it is made of", () => {
  const union = factory.blankNode("union");
  const { edges } = buildGraphModel(
    [[node("Cat", "class"), node("Dog", "class"), { term: union, kind: "class", children: [] }]],
    [],
    {
      operands: [
        { expression: union, operand: ex("Cat") },
        { expression: union, operand: ex("Dog") },
        { expression: union, operand: ex("Hidden") },
      ],
    },
  );
  expect(edges.map((e) => [e.kind, e.from, name(e.to)])).toEqual([
    ["operand", "BlankNode union", "Cat"],
    ["operand", "BlankNode union", "Dog"],
  ]);
});

test("a subclass line to an anonymous superclass, e.g. a restriction", () => {
  const restriction = factory.blankNode("restriction");
  const { edges } = buildGraphModel(
    [[node("Label", "class"), { term: restriction, kind: "class", children: [] }]],
    [],
    {
      anonymousSuperClasses: [
        { subClass: ex("Label"), superClass: restriction },
        { subClass: ex("Hidden"), superClass: restriction },
      ],
    },
  );
  expect(edges.map((e) => [e.kind, name(e.from), e.to])).toEqual([
    ["subClassOf", "Label", "BlankNode restriction"],
  ]);
});

// StayShape targets the subjects of kennel and formerKennel (domain Dog) and both ends of
// friend (Dog to Dog): one line to Dog. A class not in the graph (Kennel) gets none.
test("a shape's targetSubjectsOf and targetObjectsOf: one line to each class they imply", () => {
  const { edges } = buildGraphModel([[node("Dog", "class"), node("StayShape", "shape")]], [], {
    propertyTargets: [
      { shape: ex("StayShape"), cls: ex("Dog"), property: ex("kennel"), side: "subjects" },
      { shape: ex("StayShape"), cls: ex("Dog"), property: ex("formerKennel"), side: "subjects" },
      { shape: ex("StayShape"), cls: ex("Dog"), property: ex("friend"), side: "objects" },
      { shape: ex("StayShape"), cls: ex("Kennel"), property: ex("kennel"), side: "objects" },
    ],
  });
  expect(
    edges.map((e) => [e.kind, name(e.from), name(e.to), e.forward.map((p) => name(p.value))]),
  ).toEqual([
    ["targetSubjectsAndObjectsOf", "StayShape", "Dog", ["kennel", "formerKennel", "friend"]],
  ]);
});
