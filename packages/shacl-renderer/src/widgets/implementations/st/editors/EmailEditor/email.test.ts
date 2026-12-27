import { expect, test } from "vite-plus/test";
import { factory } from "@/helpers/factory.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { ex, st, shui, xsd } from "@/helpers/namespaces.ts";
import { select } from "@/scoring/score.ts";
import { getScoringGraph } from "@/widgets/registry.ts";
import { addressFromTerm, termFromAddress } from "./email.ts";

const { namedNode, literal } = factory;

test("a link is shown as its address, and written back as the same link", () => {
  for (const iri of ["mailto:sam@example.org", "mailto:sam%25a+b@example.org"]) {
    expect(termFromAddress(addressFromTerm(namedNode(iri)), true)).toEqual(namedNode(iri));
  }
  expect(addressFromTerm(namedNode("mailto:sam@example.org"))).toBe("sam@example.org");
  expect(addressFromTerm(namedNode("MAILTO:sam@example.org"))).toBe("sam@example.org");
  expect(addressFromTerm(namedNode("mailto:100%@example.org"))).toBe("100%@example.org");
});

test("mailto: is added to a link once, and never to text", () => {
  const link = namedNode("mailto:sam@example.org");
  expect(termFromAddress(" sam@example.org ", true)).toEqual(link);
  expect(termFromAddress("mailto:sam@example.org", true)).toEqual(link);
  expect(termFromAddress("mailto:sam@example.org", false)).toEqual(literal("sam@example.org"));
});

test("what is not an address stays an IRI that can be written, and an emptied field is empty", () => {
  expect(termFromAddress("sam <x>", true)).toEqual(namedNode("mailto:sam%20%3Cx%3E"));
  expect(termFromAddress("", true)).toEqual(namedNode(""));
  expect(termFromAddress("mailto:", true)).toEqual(namedNode(""));
  expect(termFromAddress("", false)).toEqual(literal("", xsd("string")));
});

const editorOf = async (shape: string, value: ReturnType<typeof namedNode | typeof literal>) => {
  const [shapesGraph, dataGraph] = await Promise.all([
    parseRdf(
      `@prefix sh: <http://www.w3.org/ns/shacl#> .
       @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
       @prefix ex: <http://example.org/> .
       ex:property a sh:PropertyShape ; ${shape} .`,
      "text/turtle",
    ),
    parseRdf("", "text/turtle"),
  ]);
  if (value.value) dataGraph.addQuad(factory.quad(ex("sam"), ex("email"), value));
  return select({
    focusNode: value,
    dataGraph,
    shapeNode: ex("property"),
    shapesGraph,
    scoringGraph: await getScoringGraph("edit"),
    mode: "edit",
    isImplemented: () => true,
    report: () => {},
  });
};

test.each([
  ["<http://www.w3.org/2006/vcard/ns#hasEmail>", "sh:nodeKind sh:IRI", namedNode("mailto:a@b.org")],
  ["<http://www.w3.org/2006/vcard/ns#hasEmail>", "sh:nodeKind sh:IRI", namedNode("")],
  ["<http://xmlns.com/foaf/0.1/mbox>", "sh:nodeKind sh:IRI", namedNode("")],
  ["<http://schema.org/email>", "sh:datatype xsd:string", literal("a@b.org")],
  ["<https://schema.org/email>", "sh:datatype xsd:string", literal("")],
])("%s with %s gets the email editor", async (path, type, value) => {
  expect(await editorOf(`sh:path ${path} ; ${type}`, value)).toEqual(st("EmailEditor"));
});

test("other properties, and an email from a list, keep their own editor", async () => {
  const link = namedNode("mailto:a@b.org");
  expect(await editorOf("sh:path ex:link ; sh:nodeKind sh:IRI", link)).toEqual(shui("IRIEditor"));
  expect(
    await editorOf(
      `sh:path <http://schema.org/email> ; sh:datatype xsd:string ; sh:in ( "a@b.org" "c@d.org" )`,
      literal("a@b.org"),
    ),
  ).toEqual(shui("EnumSelectEditor"));
});
