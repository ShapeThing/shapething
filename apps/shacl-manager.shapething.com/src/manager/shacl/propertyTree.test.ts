import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory, termKey } from "../data-model/rdf.ts";
import {
  getProjection,
  inheritedShapes,
  moveIntoGroup,
  moveItem,
  readTree,
  type TreeItem,
} from "./propertyTree.ts";

const own = factory.namedNode("http://example.org/model");
const imported = factory.namedNode("http://example.org/imported");
const ex = (local: string) => factory.namedNode(`http://example.org/${local}`);
const sh = (local: string) => factory.namedNode(`http://www.w3.org/ns/shacl#${local}`);

// name (in ex:general) before email, general's nested ex:naming holds given and family name.
const turtle = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix ex: <http://example.org/> .
  ex:shape sh:property ex:email, ex:gender, ex:givenName, ex:familyName, ex:note .
  ex:email sh:group ex:general ; sh:order 2 .
  ex:gender sh:group ex:general ; sh:order 1 .
  ex:givenName sh:group ex:naming ; sh:order 1 .
  ex:familyName sh:group ex:naming ; sh:order 2 .
  ex:note sh:order 5 .
  ex:general a sh:PropertyGroup ; sh:order 1 .
  ex:naming a sh:PropertyGroup ; sh:group ex:general ; sh:order 3 .
  ex:unused a sh:PropertyGroup .
`;

const dataModelOf = (ownTurtle: string, importedTurtle = ""): DataModel => {
  const store = RdfStore.createDefault();
  for (const [text, graph] of [
    [ownTurtle, own],
    [importedTurtle, imported],
  ] as const) {
    for (const quad of new Parser().parse(text)) {
      store.addQuad(factory.quad(quad.subject, quad.predicate, quad.object, graph));
    }
  }
  return {
    store,
    dataModelIRI: own,
    importedGraphIRIs: [imported],
    prefixes: {},
  } as unknown as DataModel;
};

const properties = (dataModel: DataModel) =>
  dataModel.store.getQuads(ex("shape"), sh("property")).map(({ object }) => object);

const summary = (items: TreeItem[]) =>
  items.map((item) => `${"  ".repeat(item.depth)}${item.term.value.slice(19)}`);

const tree = (dataModel: DataModel) => readTree(properties(dataModel), dataModel.store);

const idOf = (local: string) => termKey(ex(local));

test("nests properties and groups by sh:group, each level by sh:order", () => {
  const { items, unusedGroups } = tree(dataModelOf(turtle));
  expect(summary(items)).toEqual([
    "general",
    "  gender",
    "  email",
    "  naming",
    "    givenName",
    "    familyName",
    "note",
  ]);
  expect(unusedGroups.map((group) => group.value)).toEqual([ex("unused").value]);
});

test("a move writes the moved row's order only, between its new neighbours", () => {
  const dataModel = dataModelOf(turtle);
  const { items } = tree(dataModel);
  // email onto gender, not dragged sideways: first in general.
  const projection = getProjection(items, idOf("email"), idOf("gender"), 0, 20)!;
  expect(projection.parentId).toBe(idOf("general"));
  const moved = moveItem(dataModel, items, idOf("email"), idOf("gender"), projection);
  expect(summary(tree(moved).items).slice(0, 3)).toEqual(["general", "  email", "  gender"]);
  // gender 1, naming 3 keep theirs; email goes before gender.
  const orders = ["email", "gender", "naming"].map(
    (local) => moved.store.getQuads(ex(local), sh("order"), null, own)[0].object.value,
  );
  expect(orders).toEqual(["0", "1", "3"]);
});

test("dragged sideways, a row leaves its group", () => {
  const dataModel = dataModelOf(turtle);
  const { items } = tree(dataModel);
  // familyName onto itself, two levels to the left: out of naming and general.
  const projection = getProjection(items, idOf("familyName"), idOf("familyName"), -40, 20)!;
  expect(projection).toEqual({ depth: 0, parentId: null });
  const moved = moveItem(dataModel, items, idOf("familyName"), idOf("familyName"), projection);
  expect(moved.store.getQuads(ex("familyName"), sh("group"))).toEqual([]);
  expect(summary(tree(moved).items)).toContain("familyName");
});

test("dropped on an unused group, a property goes in it, first in line", () => {
  const dataModel = dataModelOf(turtle);
  const moved = moveIntoGroup(dataModel, ex("note"), ex("unused"));
  expect(summary(tree(moved).items)).toContain("unused");
  expect(moved.store.getQuads(ex("note"), sh("group"))[0].object.value).toBe(ex("unused").value);
  // A group can't go inside itself.
  expect(moveIntoGroup(dataModel, ex("general"), ex("naming"))).toBe(dataModel);
});

test("only the data model's own graph changes", () => {
  const dataModel = dataModelOf(
    turtle,
    `<http://example.org/email> <http://example.org/comment> "imported" .`,
  );
  const { items } = tree(dataModel);
  const projection = getProjection(items, idOf("email"), idOf("gender"), 0, 20)!;
  const moved = moveItem(dataModel, items, idOf("email"), idOf("gender"), projection);
  expect(moved.store.getQuads(null, null, null, imported)).toHaveLength(1);
});

test("inherited shapes: those of the target class's superclasses, nearest first", () => {
  const dataModel = dataModelOf(`
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
    @prefix ex: <http://example.org/> .
    ex:PersonShape sh:targetClass ex:Person ; sh:node ex:Other .
    ex:OtherPersonShape sh:targetClass ex:Person .
    ex:Person rdfs:subClassOf ex:Agent .
    ex:Agent rdfs:subClassOf ex:Thing .
    ex:AgentShape sh:targetClass ex:Agent .
    ex:Thing a rdfs:Class, sh:NodeShape .
  `);
  expect(inheritedShapes(dataModel, ex("PersonShape")).map((shape) => shape.value)).toEqual([
    ex("AgentShape").value,
    ex("Thing").value,
  ]);
});

test("moving among fixed rows: only the movable ones are numbered, to fit between them", () => {
  const dataModel = dataModelOf(
    `
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    @prefix ex: <http://example.org/> .
    ex:shape sh:property ex:a, ex:b .
    ex:a sh:order 5 .
    ex:b sh:order 6 .
  `,
    `
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    @prefix ex: <http://example.org/> .
    ex:inheritedShape sh:property ex:x, ex:y .
    ex:x sh:order 1 .
    ex:y sh:order 2 .
  `,
  );
  // x 1, y 2, a 5, b 6: b dropped between x and y.
  const { items } = readTree([ex("a"), ex("b"), ex("x"), ex("y")], dataModel.store);
  const idOf = (local: string) => termKey(ex(local));
  const projection = getProjection(items, idOf("b"), idOf("y"), 0, 20)!;
  const moved = moveItem(dataModel, items, idOf("b"), idOf("y"), projection);
  const order = (local: string) =>
    moved.store.getQuads(ex(local), sh("order")).map((quad) => quad.object.value);
  expect(
    readTree([ex("a"), ex("b"), ex("x"), ex("y")], moved.store).items.map(
      (item) => item.term.value,
    ),
  ).toEqual(["x", "b", "y", "a"].map((local) => ex(local).value));
  expect(order("x")).toEqual(["1"]);
  expect(order("y")).toEqual(["2"]);
  expect(order("b")).toEqual(["1.5"]);
});

test("without room between its neighbours, a move renumbers the siblings", () => {
  const dataModel = dataModelOf(`
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    @prefix ex: <http://example.org/> .
    ex:shape sh:property ex:a, ex:b, ex:c .
    ex:a sh:order 1 .
    ex:b sh:order 1 .
    ex:c sh:order 2 .
  `);
  const properties = [ex("a"), ex("b"), ex("c")];
  const { items } = readTree(properties, dataModel.store);
  const first = items[0].id;
  const second = items[1].id;
  // c dropped between the two with order 1.
  const projection = getProjection(items, idOf("c"), second, 0, 20)!;
  const moved = moveItem(dataModel, items, idOf("c"), second, projection);
  expect(readTree(properties, moved.store).items.map((item) => item.id)).toEqual([
    first,
    idOf("c"),
    second,
  ]);
  const orders = [first, idOf("c"), second].map(
    (id) =>
      moved.store.getQuads(items.find((item) => item.id === id)!.term, sh("order"), null, own)[0]
        .object.value,
  );
  expect(orders).toEqual(["1", "2", "3"]);
});
