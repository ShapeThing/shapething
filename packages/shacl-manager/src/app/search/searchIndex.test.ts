import type { NamedNode, Quad } from "@rdfjs/types";
import { DataFactory } from "rdf-data-factory";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import type { DataModel } from "../../data-model/loadDataModel.ts";
import type { TreeNode } from "../../data-model/tree.ts";
import { commitEdit } from "../../data-model/editGraphs.ts";
import { termKey } from "../../data-model/rdf.ts";
import { matchingText, searchEntries, searchMatches, textMatches } from "./searchIndex.ts";

const factory = new DataFactory();
const iri = (value: string) => factory.namedNode(`http://example.org/${value}`);
const sh = (name: string) => factory.namedNode(`http://www.w3.org/ns/shacl#${name}`);

const managed = iri("managed");
const store = RdfStore.createDefault();
const add = (s: NamedNode, p: NamedNode, o: NamedNode) =>
  store.addQuad(factory.quad(s, p, o, managed));
add(iri("PersonShape"), sh("property"), iri("nameShape"));
add(iri("PersonShape"), sh("rule"), iri("fullNameRule"));
// Its property's group, and the group that is in: found on the shape's Properties tab.
add(iri("nameShape"), sh("group"), iri("Naming"));
add(iri("Naming"), sh("group"), iri("Contact"));
// The same property shape in a second shape is found once, at the first.
add(iri("AgentShape"), sh("property"), iri("nameShape"));

const dataModel = {
  store,
  dataModelIRI: managed,
  prefixes: { ex: "http://example.org/" },
  importedGraphIRIs: [],
} as unknown as DataModel;

const node = (term: NamedNode, extra: Partial<TreeNode> = {}): TreeNode => ({
  term,
  children: [],
  origin: "managed",
  ...extra,
});

const navigation = {
  classes: [
    node(iri("Person"), {
      kind: "class",
      children: [node(iri("PersonShape"), { kind: "shape" })],
    }),
    // Context without a page of its own is not found.
    node(iri("Thing"), { kind: "class", inert: true }),
  ],
  shapesWithoutClass: [node(iri("AgentShape"), { kind: "shape" })],
  anonymousClasses: [],
};

// Person's own property and individual, on its page in the Knowledge perspective.
const members = {
  properties: {
    byDomain: new Map([[termKey(iri("Person")), [iri("name")]]]),
    subProperties: new Map([[termKey(iri("name")), [iri("givenName")]]]),
    superProperties: new Map([[termKey(iri("givenName")), [iri("name")]]]),
  },
  individuals: new Map([[termKey(iri("Person")), [iri("alice")]]]),
};

test("every page: the sidebar's, the members of its shapes, a class's properties and individuals", () => {
  const entries = searchEntries(dataModel, navigation, members);
  expect(entries.map(({ term, kind, path }) => [term.value.slice(19), kind, path])).toEqual([
    ["Person", "kind-class", "/knowledge/managed/ex:Person"],
    ["PersonShape", "kind-shape", "/shapes/managed/shape/ex:PersonShape"],
    ["AgentShape", "kind-shape", "/shapes/managed/shape/ex:AgentShape"],
    ["nameShape", "kind-property", "/shapes/managed/shape/ex:PersonShape/properties/ex:nameShape"],
    ["fullNameRule", "kind-rule", "/shapes/managed/shape/ex:PersonShape/rules/ex:fullNameRule"],
    ["Naming", "kind-group", "/shapes/managed/shape/ex:PersonShape/properties/group/ex:Naming"],
    ["Contact", "kind-group", "/shapes/managed/shape/ex:PersonShape/properties/group/ex:Contact"],
    ["name", "kind-property", "/knowledge/managed/ex:Person/properties/ex:name"],
    ["givenName", "kind-property", "/knowledge/managed/ex:Person/properties/ex:givenName"],
    ["alice", "kind-individual", "/knowledge/managed/ex:Person/individuals/ex:alice"],
  ]);
});

test("every word must match; label starts, label has, only the IRI has; the own first", () => {
  const entries = [
    { name: "Postal address", origin: "imported", iri: "" },
    { name: "Name", origin: "managed", iri: "ex:nameAddressShape" },
    { name: "Address", origin: "imported", iri: "" },
    { name: "Email address", origin: "managed", iri: "" },
  ];
  const texts = ({ name, iri }: { name: string; iri: string }) => ({ label: name, iri });
  const names = (query: string) => searchMatches(entries, query, texts).map(({ name }) => name);
  expect(names("address")).toEqual(["Address", "Email address", "Postal address", "Name"]);
  expect(names("postal addr")).toEqual(["Postal address"]);
  expect(names("  ")).toEqual([]);
});

test("a text the index found matches after the label and IRI, and says why it was found", () => {
  const entries = [
    { name: "Orphan concept", origin: "imported", iri: "", text: "Het begrip is geen topbegrip" },
    { name: "Topbegrip", origin: "imported", iri: "", text: undefined },
  ];
  const texts = ({ name, iri, text }: (typeof entries)[number]) => ({ label: name, iri, text });
  const names = (query: string) => searchMatches(entries, query, texts).map(({ name }) => name);
  expect(names("topbegrip")).toEqual(["Topbegrip", "Orphan concept"]);
  expect(names("geen topbegrip")).toEqual(["Orphan concept"]);
  expect(matchingText("Orphan concept", entries[0].text, "geen topbegrip")).toBe(
    "Het begrip is geen topbegrip",
  );
  expect(matchingText("Topbegrip", "Topbegrip", "topbegrip")).toBeUndefined();
});

test("the text index finds a node by its texts and its blank nodes' texts, and follows edits", async () => {
  const store = RdfStore.createDefault();
  const text = (value: string) => factory.literal(value, "nl");
  store.addQuad(
    factory.quad(
      iri("OrphanConcept"),
      sh("message"),
      text("Het begrip is geen topbegrip"),
      managed,
    ),
  );
  const property = factory.blankNode();
  store.addQuad(factory.quad(iri("PersonShape"), sh("property"), property, managed));
  store.addQuad(factory.quad(property, sh("description"), text("Waar iemand woont"), managed));
  const model = { ...dataModel, store } as DataModel;
  const keys = async (dataModel: DataModel, query: string) => [
    ...(await textMatches(dataModel, query)).keys(),
  ];
  expect(await keys(model, "Het begrip is geen topbegrip")).toEqual([
    termKey(iri("OrphanConcept")),
  ]);
  expect(await keys(model, "woont")).toContain(termKey(iri("PersonShape")));
  expect(await keys(model, "nergens")).toEqual([]);

  // An edit: a new store, the index carried over with the difference.
  const edited = commitEdit(
    model,
    storeOf([
      factory.quad(iri("OrphanConcept"), sh("message"), text("Nergens onder of naast"), managed),
    ]),
  );
  expect(await keys(edited, "nergens")).toEqual([termKey(iri("OrphanConcept"))]);
  expect(await keys(edited, "topbegrip")).toEqual([]);
});

const storeOf = (quads: Quad[]) => {
  const store = RdfStore.createDefault();
  for (const quad of quads) store.addQuad(quad);
  return store;
};
