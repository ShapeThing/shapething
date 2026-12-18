import type { Quad } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { factory } from "../data-model/rdf.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { contextScheme } from "./contextScheme.ts";

const graph = (name: string) => factory.namedNode(`http://example.org/${name}`);
const type = factory.namedNode("http://www.w3.org/1999/02/22-rdf-syntax-ns#type");
const conceptScheme = factory.namedNode("http://www.w3.org/2004/02/skos/core#ConceptScheme");

// A concept scheme `subject` declared in graph `name` - a quad tagged with that graph, the way a
// loaded graph's quads are.
const declaresScheme = (name: string, subject: string): Quad =>
  factory.quad(graph(subject), type, conceptScheme, graph(name));

const dataModelOf = (graphs: Record<string, Quad[]>): DataModel => {
  const store = RdfStore.createDefault();
  for (const quads of Object.values(graphs)) for (const quad of quads) store.addQuad(quad);
  return { store, dataModelIRI: graph("main") } as DataModel;
};

test("the loaded graph's one concept scheme is the context scheme", () => {
  const data = dataModelOf({ main: [declaresScheme("main", "thesaurus")] });

  expect(contextScheme(data)?.value).toBe("http://example.org/thesaurus");
});

test("the same scheme stated twice counts once", () => {
  const data = dataModelOf({
    main: [declaresScheme("main", "thesaurus"), declaresScheme("main", "thesaurus")],
  });

  expect(contextScheme(data)?.value).toBe("http://example.org/thesaurus");
});

test("several schemes in the loaded graph leave the context scheme undefined", () => {
  const data = dataModelOf({ main: [declaresScheme("main", "a"), declaresScheme("main", "b")] });

  expect(contextScheme(data)).toBeUndefined();
});

test("a scheme only an imported graph declares is not the context scheme", () => {
  const data = dataModelOf({ main: [], imported: [declaresScheme("imported", "thesaurus")] });

  expect(contextScheme(data)).toBeUndefined();
});

test("a graph with no concept scheme has no context scheme", () => {
  const data = dataModelOf({ main: [] });

  expect(contextScheme(data)).toBeUndefined();
});
