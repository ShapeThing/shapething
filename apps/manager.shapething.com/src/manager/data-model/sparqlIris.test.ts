import { expect, test } from "vitest";
import { sparqlIris } from "./sparqlIris.ts";

const prefixes = { ex: "http://example.org/", "": "http://example.org/own#" };

test("IRIs in full, by a given prefix and by the query's own", () => {
  const query = `PREFIX v: <http://vocabulary.example/#>
    SELECT ?x WHERE { ?x a ex:Dish ; v:by/ex:part.of* <http://example.org/a#b> ; :own ex:end. }`;
  expect(sparqlIris(query, prefixes)).toEqual([
    "http://example.org/Dish",
    "http://vocabulary.example/#by",
    "http://example.org/part.of",
    "http://example.org/a#b",
    "http://example.org/own#own",
    "http://example.org/end",
  ]);
});

test("not what a text, a comment, a variable or a blank node says, nor an unknown prefix", () => {
  const query = `# ex:comment
    SELECT ?a WHERE { ?a other:b "ex:text \\" ex:more", 'ex:c'@en, """ex:d "ex:e" """ ; ex:f _:ex .
      FILTER(?a < 3 && ?b > 2) }`;
  expect(sparqlIris(query, prefixes)).toEqual(["http://example.org/f"]);
});
