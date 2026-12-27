import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { ex } from "@/helpers/namespaces.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { clearOwlImportsCache } from "@/preprocess/resolveRdfSources.ts";
import { generate } from "@/outputs/generate.ts";
import { jsToRdf } from "@/outputs/js-to-rdf.ts";
import { rdfToJs } from "@/outputs/rdf-to-js.ts";
import { shaclToType } from "@/outputs/shacl-to-type.ts";

// The tools take any RdfSource for their graphs, resolved as the renderer resolves its graph props.

let fixtures: Record<string, string> = {};
let fetchCalls: string[] = [];

beforeEach(() => {
  clearOwlImportsCache();
  fixtures = {};
  fetchCalls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL | string) => {
      const href = String(url);
      fetchCalls.push(href);
      const text = fixtures[href];
      if (text === undefined) throw new Error(`Unexpected fetch: ${href}`);
      return new Response(text, { status: 200 });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const bookShape = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix ex: <http://example.org/> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

  ex:Book a sh:NodeShape ;
    sh:property [ sh:path ex:title ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] .
`;

const authorShape = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix ex: <http://example.org/> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

  ex:Author a sh:NodeShape ;
    sh:property [ sh:path ex:name ; sh:datatype xsd:string ; sh:maxCount 1 ] .
`;

test("shaclToType - takes Turtle text", async () => {
  const types = await shaclToType({ shapesGraph: bookShape });
  expect(types.get("Book")).toContain("title: string;");
});

test("shaclToType - takes a list of sources, merged", async () => {
  const types = await shaclToType({ shapesGraph: [bookShape, authorShape] });
  expect([...types.keys()].sort()).toEqual(["Author", "Book"]);
});

test("shaclToType - follows owl:imports of a shapes graph given as a URL", async () => {
  fixtures["http://example.org/shapes.ttl"] = `
    @prefix owl: <http://www.w3.org/2002/07/owl#> .
    ${bookShape}
    <http://example.org/shapes> owl:imports <http://example.org/author.ttl> .
  `;
  fixtures["http://example.org/author.ttl"] = authorShape;

  const types = await shaclToType({ shapesGraph: new URL("http://example.org/shapes.ttl") });
  expect([...types.keys()].sort()).toEqual(["Author", "Book"]);
});

test("rdfToJs - shapes and data in one file are fetched once", async () => {
  fixtures["http://example.org/book.ttl"] = `
    ${bookShape}
    ex:dune ex:title "Dune" .
  `;
  const url = new URL("http://example.org/book.ttl");

  const book = await rdfToJs({
    shapesGraph: url,
    dataGraph: url,
    focusNode: ex("dune"),
    nodeShapes: [ex("Book")],
  });

  expect(book).toEqual({ title: "Dune" });
  expect(fetchCalls).toEqual(["http://example.org/book.ttl"]);
});

test("jsToRdf - merges with a given dataGraph store without writing to it", async () => {
  const existing = await parseRdf(
    `<http://example.org/other> <http://example.org/title> "Other" .`,
    "text/turtle",
  );

  const dataGraph = await jsToRdf({
    shapesGraph: bookShape,
    dataGraph: existing,
    focusNode: ex("dune"),
    nodeShapes: [ex("Book")],
    data: { title: "Dune" },
  });

  expect(dataGraph.getQuads(ex("dune"), ex("title")).length).toBe(1);
  expect(dataGraph.getQuads(ex("other"), ex("title")).length).toBe(1);
  expect(existing.getQuads(ex("dune")).length).toBe(0);
});

test("generate - merges with a given dataGraph store without writing to it", async () => {
  const existing = await parseRdf(
    `<http://example.org/other> <http://example.org/title> "Other" .`,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph: bookShape,
    dataGraph: existing,
    focusNode: ex("generated"),
    nodeShapes: [ex("Book")],
    seed: 1,
  });

  expect(dataGraph.getQuads(ex("generated"), ex("title")).length).toBe(1);
  expect(dataGraph.getQuads(ex("other"), ex("title")).length).toBe(1);
  expect(existing.getQuads(ex("generated")).length).toBe(0);
});

test("generate - leaves owl:imports alone with enableOwlImports false", async () => {
  const dataGraph = await generate({
    shapesGraph: `
      ${bookShape}
      <http://example.org/shapes> <http://www.w3.org/2002/07/owl#imports> <http://example.org/author.ttl> .
    `,
    focusNode: ex("generated"),
    nodeShapes: [ex("Book")],
    enableOwlImports: false,
  });

  expect(dataGraph.getQuads(ex("generated"), ex("title")).length).toBe(1);
  expect(fetchCalls).toEqual([]);
});
