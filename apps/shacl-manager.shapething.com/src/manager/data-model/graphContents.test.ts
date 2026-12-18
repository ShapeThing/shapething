import type { Quad } from "@rdfjs/types";
import { Parser } from "n3";
import { expect, test } from "vitest";
import { graphContents } from "./graphContents.ts";

const parse = (turtle: string) =>
  new Parser().parse(
    `@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
     @prefix ex: <http://example.org/> .
     ${turtle}`,
  ) as Quad[];

test("counts triples, concepts and concept schemes", () => {
  expect(
    graphContents(
      parse(`ex:scheme a skos:ConceptScheme .
             ex:a a skos:Concept ; skos:inScheme ex:scheme .
             ex:b a skos:Concept ; skos:broader ex:a .
             ex:b a skos:Concept .`),
    ),
  ).toEqual({ triples: 6, concepts: 2, conceptSchemes: 1 });
});

test("a graph without SKOS has only its size", () => {
  expect(graphContents(parse(`ex:alice ex:knows ex:bob .`))).toEqual({
    triples: 1,
    concepts: 0,
    conceptSchemes: 0,
  });
});
