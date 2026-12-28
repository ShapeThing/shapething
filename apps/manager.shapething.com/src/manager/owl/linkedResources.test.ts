import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vite-plus/test";
import { factory } from "../data-model/rdf.ts";
import { linkedClasses } from "./linkedResources.ts";

test("linkedClasses finds the classes of links, also in nested shapes and alternatives", () => {
  const store = RdfStore.createDefault();
  const turtle = `
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    @prefix ex: <http://example.org/> .
    ex:Recipe sh:property [ sh:class ex:Chef ], [ sh:node ex:Line ],
      [ sh:or ( [ sh:class ex:Cuisine ] [ sh:nodeKind sh:Literal ] ) ] .
    ex:Line sh:property [ sh:class ex:Ingredient ], [ sh:node ex:Recipe ] .
    ex:Other sh:property [ sh:class ex:Restaurant ] .
  `;
  for (const quad of new Parser().parse(turtle)) store.addQuad(quad);

  expect(linkedClasses(store, [factory.namedNode("http://example.org/Recipe")])).toEqual([
    "http://example.org/Chef",
    "http://example.org/Cuisine",
    "http://example.org/Ingredient",
  ]);
});
