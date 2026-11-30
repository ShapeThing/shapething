import { TextStore } from "@shapething/textstore";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vite-plus/test";
import contactShape from "./addressbook.shapething.com.ttl?raw";
import {
  duplicatesIn,
  findDuplicates,
  nameKey,
  telephoneKey,
  type DuplicateRow,
} from "./duplicates.ts";

const { namedNode, literal, quad } = DataFactory;
const schema = (name: string) => namedNode(`https://schema.org/${name}`);

const rows = (id: string, values: { name?: string; email?: string; telephone?: string }[]) =>
  values.map(({ name, email, telephone }): DuplicateRow => ({
    graph: namedNode(`file:///book/contacts/${id}`),
    contact: namedNode(`file:///book/contacts/${id}`),
    // The name in one shui:LabelRole property.
    labelPath: name ? namedNode("https://schema.org/name") : undefined,
    label: name ? literal(name) : undefined,
    email: email ? literal(email) : undefined,
    telephone: telephone ? literal(telephone) : undefined,
  }));

const ids = (groups: ReturnType<typeof findDuplicates>) =>
  groups.map(({ people }) => people.map(({ graph }) => graph.value.split("/").pop()));

test("a name is the same name whatever its case, accents and order", () => {
  expect(nameKey("Doe, John")).toBe(nameKey("john dóe"));
  expect(nameKey("Jo Doe")).not.toBe(nameKey("John Doe"));
});

test("a phone number is the same number with or without its country code", () => {
  expect(telephoneKey("+31 6 12345678")).toBe(telephoneKey("06-12345678"));
  expect(telephoneKey("0031612345678")).toBe(telephoneKey("06 1234 5678"));
  expect(telephoneKey("112")).toBeUndefined();
});

test("groups people by name, email address or phone number, joined through each other", () => {
  const groups = findDuplicates([
    ...rows("a", [{ name: "Ada Lovelace", email: "ada@example.org" }]),
    ...rows("b", [{ name: "Lovelace, Ada" }]),
    ...rows("c", [{ name: "Countess", email: "ADA@example.org", telephone: "+44 20 1234 5678" }]),
    ...rows("d", [{ name: "Someone", telephone: "020 1234 5678" }]),
    ...rows("e", [{ name: "Charles Babbage", telephone: "112" }]),
    ...rows("f", [{ name: "Someone else", telephone: "112" }]),
  ]);
  // c has the most to say, so the others are merged into them; b, with nothing but a name, last.
  expect(ids(groups)).toEqual([["c", "a", "d", "b"]]);
  expect(groups[0].reasons).toEqual([
    "The same name, Ada Lovelace",
    "The same email address, ada@example.org",
    "The same phone number, +44 20 1234 5678",
  ]);
  expect(groups[0].key).toBe(
    ["a", "b", "c", "d"].map((id) => `file:///book/contacts/${id}`).join(" "),
  );
});

test("one person with a name and two addresses is no one's duplicate", () => {
  expect(
    findDuplicates(
      rows("a", [
        { name: "Ada", email: "a@x.org" },
        { name: "Ada", email: "b@x.org" },
      ]),
    ),
  ).toEqual([]);
});

test("finds duplicates by the properties with ab:EmailRole and ab:TelephoneRole", async () => {
  const base = "file:///book/";
  const shapeGraph = namedNode(`${base}app/addressbook.shapething.com`);
  const shape = (ttl: string) =>
    new Parser({ baseIRI: shapeGraph.value })
      .parse(ttl)
      .map(({ subject, predicate, object }) => quad(subject, predicate, object, shapeGraph));
  const person = (id: string, given: string, values: [string, string][]) => {
    const graph = namedNode(`${base}contacts/${id}`);
    return [
      quad(
        graph,
        namedNode("http://www.w3.org/1999/02/22-rdf-syntax-ns#type"),
        schema("Person"),
        graph,
      ),
      quad(graph, schema("givenName"), literal(given), graph),
      ...values.map(([property, value]) => quad(graph, schema(property), literal(value), graph)),
    ];
  };
  const people = [
    ...person("a", "Ada", [["email", "ada@example.org"]]),
    ...person("b", "Countess", [["email", "ADA@example.org"]]),
    ...person("c", "Someone", [["url", "+44 20 1234 5678"]]),
    ...person("d", "Someone else", [["url", "020 1234 5678"]]),
  ];
  const store = (ttl: string) => {
    const rdfStore = RdfStore.createDefault();
    rdfStore.addQuads([...people, ...shape(ttl)]);
    return new TextStore({ store: rdfStore });
  };

  expect(ids(await duplicatesIn(store(contactShape)))).toEqual([["a", "b"]]);
  // The phone number in another property: found by that one.
  const urlPhone = contactShape
    .replace("shui:propertyRole ab:TelephoneRole ;", "")
    .replace("sh:path schema:url ;", "sh:path schema:url ; shui:propertyRole ab:TelephoneRole ;");
  expect(ids(await duplicatesIn(store(urlPhone)))).toEqual([
    ["a", "b"],
    ["c", "d"],
  ]);
});
