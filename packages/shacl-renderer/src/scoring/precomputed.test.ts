import { expect, test } from "vite-plus/test";
import { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { rdf, xsd } from "@/helpers/namespaces.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import {
  cachedValidate,
  matcherDataGraphShapes,
  seedValueOnlyResults,
  valueOnlyResultKey,
} from "@/scoring/helpers.ts";
import { precomputeScoring } from "@/scoring/precompute.ts";
import { MODES, scoringGraphFor } from "@/scoring/split.ts";
import { validate } from "@/validation/validate.ts";
import { defaultWidgets, getCombinedScoringGraph } from "@/widgets/registry.ts";
import precomputed from "virtual:precomputed-scoring";

const copy = (store: RdfStore) => {
  const result = RdfStore.createDefault();
  for (const quad of store.readQuads()) result.addQuad(quad);
  return result;
};

test("the build computed its results from the same graph the registry builds at runtime", async () => {
  // A copy: the registry's own graph is already marked as validated, and this should validate.
  const runtime = copy(await getCombinedScoringGraph(defaultWidgets));
  expect(await precomputeScoring(runtime, defaultWidgets)).toEqual(precomputed);
});

test("every mode has seeded value classes", () => {
  for (const mode of MODES) {
    expect(precomputed.modes[mode].shapes.length, mode).toBeGreaterThan(0);
    expect(precomputed.modes[mode].results.join(""), mode).toMatch(/1/);
  }
});

test("seeded results agree with the SHACL engine for real values", async () => {
  const dataGraph = await parseRdf(
    `
    @prefix ex: <http://example.org/> .
    @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
    @prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
    ex:book ex:title "Een titel"@nl, "A title"@en-GB ;
      ex:isbn "978-3-16-148410-0" ;
      ex:published "2021-03-04"^^xsd:date, "2021-13-45"^^xsd:date ;
      ex:updated "2021-03-04T10:00:00Z"^^xsd:dateTime ;
      ex:pages 320, "many"^^xsd:integer ;
      ex:price 12.5 ;
      ex:available true ;
      ex:homepage <https://example.org/books/1> ;
      ex:cover <https://example.org/covers/1.JPG>, <https://example.org/covers/1.webp>, "cover.png" ;
      ex:document <https://example.org/docs/1.pdf> ;
      ex:link "https://example.org"^^xsd:anyURI ;
      ex:body "<p>Hi</p>"^^rdf:HTML ;
      ex:custom "x"^^<http://example.org/customDatatype> ;
      ex:publisher [ ex:name "Uitgeverij" ] .
    `,
    "text/turtle",
  );
  const values = dataGraph.getQuads().map(({ object }) => object);
  values.push(factory.literal("", xsd("string")), factory.literal("x", rdf("langString")));

  const combined = await getCombinedScoringGraph(defaultWidgets);
  let seededChecks = 0;
  for (const mode of MODES) {
    const seededGraph = scoringGraphFor(combined, defaultWidgets, mode);
    const plainGraph = copy(seededGraph);
    for (const shapeNode of matcherDataGraphShapes(seededGraph)) {
      for (const focusNode of values) {
        const key = valueOnlyResultKey(focusNode, shapeNode, seededGraph);
        const props = { focusNode, targetGraph: dataGraph, shapeNode };
        const expected = await validate({ ...props, shapesGraph: plainGraph });
        expect(
          await cachedValidate({ ...props, shapesGraph: seededGraph }),
          `${mode} ${shapeNode.value} ${focusNode.value} (${key})`,
        ).toBe(expected);
        if (key && precomputed.modes[mode].shapes.length) seededChecks++;
      }
    }
  }
  expect(seededChecks).toBeGreaterThan(0);
});

test("seeds stop applying once the graph changes", async () => {
  const graph = copy(
    scoringGraphFor(await getCombinedScoringGraph(defaultWidgets), defaultWidgets, "edit"),
  );
  const shapeNode = matcherDataGraphShapes(graph).find((node) => node.value.endsWith("isDate"))!;
  const focusNode = factory.literal("2021-03-04", xsd("date"));
  const targetGraph = RdfStore.createDefault();
  targetGraph.addQuad(
    factory.quad(factory.namedNode("urn:s"), factory.namedNode("urn:p"), focusNode),
  );
  const props = { focusNode, targetGraph, shapeNode, shapesGraph: graph };

  // A deliberately wrong seed, to see whether it is used.
  seedValueOnlyResults(graph, new Map([[valueOnlyResultKey(focusNode, shapeNode, graph)!, false]]));
  expect(await cachedValidate(props)).toBe(false);

  graph.addQuad(
    factory.quad(factory.namedNode("urn:changed"), rdf("type"), factory.namedNode("urn:x")),
  );
  expect(await cachedValidate(props)).toBe(true);
});
