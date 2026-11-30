import { TextStore } from "@shapething/textstore";
import type { Quad } from "@rdfjs/types";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vite-plus/test";
import contactShape from "./addressbook.shapething.com.ttl?raw";
import { listContacts, searchContacts, tagCounts, withTags } from "./contacts.ts";

const { namedNode, literal, quad } = DataFactory;

const storeOf = (quads: Quad[]) => {
  const store = RdfStore.createDefault();
  store.addQuads(quads);
  return store;
};
const schema = (name: string) => namedNode(`https://schema.org/${name}`);
const type = namedNode("http://www.w3.org/1999/02/22-rdf-syntax-ns#type");
const base = "file:///book/";

// A folder as the LocalStore gives it: each file a named graph, a contact one of them. The name is
// "first last", or [first, last] for a last name of more than one word.
const contact = (
  id: string,
  name: string | [string, string] | undefined,
  email?: string,
  tags: string[] = [],
) => {
  const graph = namedNode(`${base}contacts/${id}`);
  const [givenName, familyName] =
    typeof name === "string" ? [name.split(" ")[0], name.split(" ")[1]] : (name ?? []);
  return [
    quad(graph, type, schema("Person"), graph),
    ...(givenName ? [quad(graph, schema("givenName"), literal(givenName), graph)] : []),
    ...(familyName ? [quad(graph, schema("familyName"), literal(familyName), graph)] : []),
    ...(email ? [quad(graph, schema("email"), literal(email), graph)] : []),
    ...tags.map((tag) => quad(graph, schema("keywords"), literal(tag), graph)),
  ];
};

const shapeGraph = namedNode(`${base}app/addressbook.shapething.com`);

// The contact shape as the folder has it, in a graph of its own: the list reads its property roles.
const shapeQuads = (shape = contactShape) =>
  new Parser({ baseIRI: shapeGraph.value })
    .parse(shape)
    .map(({ subject, predicate, object }) => quad(subject, predicate, object, shapeGraph));

// The shape's own literals are indexed too, but its graph holds no contact.
const createStore = (shape: Quad[] = shapeQuads()) =>
  new TextStore({
    store: storeOf([
      ...contact("b", "Johanna Doe", "johanna@example.org", ["family", "Book club"]),
      ...contact("a", "Frank Doe", "frank@example.com", ["Family"]),
      ...contact("c", undefined),
      ...shape,
    ]),
  });

test("lists every contact by name, a contact without a name by its IRI", async () => {
  const contacts = await listContacts(createStore());
  expect(contacts.map(({ label }) => label)).toEqual(["c", "Frank Doe", "Johanna Doe"]);
  expect(contacts[1].graph.value).toBe(`${base}contacts/a`);
  expect(contacts[1].contact.value).toBe(`${base}contacts/a`);
});

test("finds contacts by any of their texts", async () => {
  const store = createStore();
  expect((await searchContacts(store, "Joh")).map(({ label }) => label)).toEqual(["Johanna Doe"]);
  expect((await searchContacts(store, "example.com")).map(({ label }) => label)).toEqual([
    "Frank Doe",
  ]);
  expect((await searchContacts(store, "Doe")).map(({ label }) => label)).toEqual([
    "Frank Doe",
    "Johanna Doe",
  ]);
  expect(await searchContacts(store, "Name")).toEqual([]);
  expect(await searchContacts(store, "Nobody")).toEqual([]);
});

test("the search text is a literal, not part of the query", async () => {
  expect(await searchContacts(createStore(), '" } } SELECT * { ?s ?p ?o')).toEqual([]);
});

test("lists every contact once, with its tags", async () => {
  const contacts = await listContacts(createStore());
  expect(contacts.map(({ label, tags }) => [label, tags])).toEqual([
    ["c", []],
    ["Frank Doe", ["Family"]],
    ["Johanna Doe", ["Book club", "family"]],
  ]);
});

test("names contacts by the shape's shui:LabelRole property", async () => {
  const emailLabel = shapeQuads(
    contactShape
      .replaceAll("shui:propertyRole shui:LabelRole ;", "")
      .replace(
        "sh:path schema:email ;",
        "sh:path schema:email ; shui:propertyRole shui:LabelRole ;",
      ),
  );
  expect((await listContacts(createStore(emailLabel))).map(({ label }) => label)).toEqual([
    "c",
    "frank@example.com",
    "johanna@example.org",
  ]);
});

test("counts the tags whatever their case, and filters by all of them", async () => {
  const contacts = await listContacts(createStore());
  expect(tagCounts(contacts)).toEqual([
    { tag: "Book club", count: 1 },
    { tag: "Family", count: 2 },
  ]);
  const only = (tag: string) => ({ tag, mode: "only" as const });
  const not = (tag: string) => ({ tag, mode: "not" as const });
  const labels = (rules: Parameters<typeof withTags>[1]) =>
    withTags(contacts, rules).map(({ label }) => label);
  expect(labels([only("FAMILY")])).toEqual(["Frank Doe", "Johanna Doe"]);
  expect(labels([only("family"), only("book club")])).toEqual(["Johanna Doe"]);
  expect(labels([not("family")])).toEqual(["c"]);
  expect(labels([only("family"), not("Book club")])).toEqual(["Frank Doe"]);
  expect(withTags(contacts, [])).toHaveLength(3);
});

test("finds contacts by their tags", async () => {
  expect((await searchContacts(createStore(), "Book club")).map(({ label }) => label)).toEqual([
    "Johanna Doe",
  ]);
});

test("takes the tags from the property with ab:TagRole", async () => {
  const emailTags = shapeQuads(
    contactShape
      .replace("shui:ClassificationRole, ab:TagRole", "shui:ClassificationRole")
      .replace("shui:propertyRole ab:EmailRole", "shui:propertyRole ab:EmailRole, ab:TagRole"),
  );
  const contacts = await listContacts(createStore(emailTags));
  expect(contacts.map(({ label, tags }) => [label, tags])).toEqual([
    ["c", []],
    ["Frank Doe", ["frank@example.com"]],
    ["Johanna Doe", ["johanna@example.org"]],
  ]);
});

test("without a property with ab:TagRole no one has tags", async () => {
  const noTags = shapeQuads(contactShape.replace(", ab:TagRole", ""));
  const contacts = await listContacts(createStore(noTags));
  expect(contacts.every(({ tags }) => tags.length === 0)).toBe(true);
});
