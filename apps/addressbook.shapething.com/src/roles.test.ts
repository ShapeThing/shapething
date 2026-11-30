import { shui } from "@shapething/shacl-renderer";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vite-plus/test";
import contactShape from "./addressbook.shapething.com.ttl?raw";
import { EMAIL_ROLE, labelIn, rolePaths, TAG_ROLE, TELEPHONE_ROLE } from "./roles.ts";

const { namedNode, literal, quad } = DataFactory;
const schema = (name: string) => namedNode(`https://schema.org/${name}`);

const shapesOf = (ttl: string) => {
  const store = RdfStore.createDefault();
  store.addQuads(new Parser({ baseIRI: "file:///book/app/addressbook.shapething.com" }).parse(ttl));
  return store;
};

test("finds the properties by their roles in the contact shape", () => {
  const shapes = shapesOf(contactShape);
  const values = (role: Parameters<typeof rolePaths>[1]) =>
    rolePaths(shapes, role).map(({ value }) => value);
  expect(values(shui("LabelRole"))).toEqual([
    schema("givenName").value,
    schema("familyName").value,
  ]);
  expect(values(TAG_ROLE)).toEqual([schema("keywords").value]);
  expect(values(EMAIL_ROLE)).toEqual([schema("email").value]);
  expect(values(TELEPHONE_ROLE)).toEqual([schema("telephone").value]);
});

test("a person's label is their shui:LabelRole values, by sh:order", () => {
  const ada = namedNode("file:///book/contacts/draft");
  const quads = [
    quad(ada, schema("familyName"), literal("Lovelace")),
    quad(ada, schema("givenName"), literal("Ada")),
    quad(ada, schema("email"), literal("ada@example.org")),
  ];
  expect(labelIn(shapesOf(contactShape), quads, ada)).toBe("Ada Lovelace");
  const byEmail = contactShape
    .replaceAll("shui:propertyRole shui:LabelRole ;", "")
    .replace(
      "shui:propertyRole ab:EmailRole ;",
      "shui:propertyRole ab:EmailRole, shui:LabelRole ;",
    );
  expect(labelIn(shapesOf(byEmail), quads, ada)).toBe("ada@example.org");
});
