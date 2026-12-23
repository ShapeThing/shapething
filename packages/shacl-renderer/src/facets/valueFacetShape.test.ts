import { expect, test } from "vite-plus/test";
import { compileTargets } from "@/facets/compileFilter.ts";
import { facetRoleProperties, valueFacetShape } from "@/facets/valueFacetShape.ts";
import { ex, sh } from "@/helpers/namespaces.ts";
import { parseRdf } from "@/helpers/rdf.ts";

const shapes = () =>
  parseRdf(
    `
    @prefix ex: <http://example.org/> .
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
    @prefix st: <http://shapething.com/> .
    ex:FruitName a sh:NodeShape ;
      sh:property ex:name, ex:photo .
    ex:name sh:path ex:label ; shui:propertyRole shui:LabelRole, st:FacetRole .
    ex:photo sh:path ex:image ; shui:propertyRole shui:DepictionRole .
  `,
    "text/turtle",
  );

test("facetRoleProperties: only the properties with the st:FacetRole", async () => {
  const properties = facetRoleProperties([ex("FruitName")], await shapes());
  expect(properties.map(({ value }) => value)).toEqual([ex("name").value]);
});

test("valueFacetShape targets the classes and leaves the shapes graph as it is", async () => {
  const shapesGraph = await shapes();
  const { size } = shapesGraph;
  const facetShape = valueFacetShape([ex("name")], [ex("Fruit")], shapesGraph);
  expect(shapesGraph.size).toBe(size);
  expect(
    facetShape.shapesGraph
      .getQuads(facetShape.nodeShape, sh("property"))
      .map((q) => q.object.value),
  ).toEqual([ex("name").value]);
  expect(
    compileTargets([facetShape.nodeShape], facetShape.shapesGraph, { classGraphs: [] }),
  ).toContain(`?this a <${ex("Fruit").value}>`);
});
