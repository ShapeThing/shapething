import { expect, test } from "vite-plus/test";
import { parseRdf } from "@/helpers/rdf.ts";
import { ex, queryPrefixes } from "@/helpers/namespaces.ts";
import {
  applyBundle,
  searchGroupsFor,
  suggestedIriOptions,
  suggestedSingleValues,
  suggestedValuesExpressions,
} from "@/helpers/suggestedValues.ts";
import { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { defaultWidgets } from "@/widgets/registry.ts";

const createShape = async (
  shapesTurtle: string,
  dataTurtle = "",
  propertyShapes = ["property1"],
) => {
  const shapesGraph = await parseRdf(`${queryPrefixes}\n\n${shapesTurtle}`, "text/turtle");
  const dataGraph = await parseRdf(`${queryPrefixes}\n\n${dataTurtle}`, "text/turtle");
  return new PropertyUIElement({
    widgetRegistry: defaultWidgets,
    shapesGraph,
    dataGraph,
    focusNode: ex("Subject"),
    propertyShapes: propertyShapes.map((name) => ex(name)),
  });
};

const bundleShape = `
  ex:property1 a sh:PropertyShape ; sh:path ex:imports ;
    st:suggestedValues (
      ex:single
      [ rdfs:label "Set"@en, "Verzameling"@nl ; rdf:value ( ex:a ex:b ex:c ) ]
    ) .
`;

test("suggestedIriOptions - splits single values from bundles, the label in the asked language", async () => {
  const shape = await createShape(bundleShape);
  const { values, bundles } = suggestedIriOptions(shape, ["nl"]);
  expect(values).toEqual([ex("single")]);
  expect(bundles).toHaveLength(1);
  expect(bundles[0].label).toBe("Verzameling");
  expect(bundles[0].values).toEqual([ex("a"), ex("b"), ex("c")]);
});

test("suggestedIriOptions - no bundles for a property of at most one value", async () => {
  const shape = await createShape(bundleShape.replace(" .\n", " ; sh:maxCount 1 .\n"));
  expect(suggestedIriOptions(shape, ["en"]).bundles).toEqual([]);
  expect(suggestedIriOptions(shape, ["en"]).values).toEqual([ex("single")]);
});

test("suggestedIriOptions - nothing with sh:in", async () => {
  const shape = await createShape(bundleShape.replace(" .\n", " ; sh:in ( ex:x ) .\n"));
  expect(suggestedIriOptions(shape, ["en"])).toEqual({ values: [], bundles: [] });
});

test("suggestedIriOptions - keeps the bundles of every grouped shape", async () => {
  const shape = await createShape(
    `${bundleShape}
    ex:property2 a sh:PropertyShape ; sh:path ex:imports ;
      st:suggestedValues ( [ rdfs:label "Other" ; rdf:value ( ex:d ) ] ) .`,
    "",
    ["property1", "property2"],
  );
  const labels = suggestedIriOptions(shape, ["en"]).bundles.map((bundle) => bundle.label);
  expect(labels.sort()).toEqual(["Other", "Set"]);
});

test("suggestedSingleValues - leaves bundles out", async () => {
  const shape = await createShape(bundleShape);
  expect(suggestedSingleValues(shape)).toEqual([ex("single")]);
});

test("applyBundle - writes the values not there yet, the first through setTerm", async () => {
  const shape = await createShape(bundleShape, "ex:Subject ex:imports ex:b .");
  const { bundles } = suggestedIriOptions(shape, ["en"]);
  const empty = ex("");
  const written: string[] = [];
  const result = applyBundle(
    shape,
    empty,
    (term) => {
      written.push(term.value);
      shape.addObject(term);
    },
    bundles[0].values,
  );
  expect(written).toEqual([ex("a").value]);
  expect(result.equals(ex("a"))).toBe(true);
  expect(
    shape
      .getObjects()
      .map((term) => term.value)
      .sort(),
  ).toEqual([ex("a").value, ex("b").value, ex("c").value]);
});

test("applyBundle - writes nothing when every value is already there", async () => {
  const shape = await createShape(bundleShape, "ex:Subject ex:imports ex:a, ex:b, ex:c .");
  const { bundles } = suggestedIriOptions(shape, ["en"]);
  let called = false;
  const result = applyBundle(shape, ex("a"), () => (called = true), bundles[0].values);
  expect(called).toBe(false);
  expect(result.equals(ex("a"))).toBe(true);
});

const expressionShape = `
  PREFIX shnex: <http://www.w3.org/ns/shacl-node-expr#>
  ex:property1 a sh:PropertyShape ; sh:path ex:imports ;
    st:suggestedValues ( ex:single [ shnex:pathValues ex:knows ] ) .
`;

test("suggestedValuesExpressions - parses a node expression item, which the other helpers leave out", async () => {
  const shape = await createShape(expressionShape);
  expect(suggestedValuesExpressions(shape)).toEqual([
    { type: "pathValues", path: { type: "predicate", predicate: ex("knows") } },
  ]);
  expect(suggestedIriOptions(shape, ["en"]).values).toEqual([ex("single")]);
  expect(suggestedSingleValues(shape)).toEqual([ex("single")]);
});

test("suggestedValuesExpressions - none with sh:in", async () => {
  const shape = await createShape(expressionShape.replace(" .\n", " ; sh:in ( ex:x ) .\n"));
  expect(suggestedValuesExpressions(shape)).toEqual([]);
});

const searchShape = `
  ex:property1 a sh:PropertyShape ; sh:path ex:imports ;
    st:searchValues (
      ex:single
      [ rdfs:label "Project graphs"@en, "Projectgraphs"@nl ; rdf:value ( ex:a ex:b ) ]
    ) .
`;

test("searchGroupsFor - a plain IRI and a labeled bundle, the label in the asked language", async () => {
  const shape = await createShape(searchShape);
  expect(searchGroupsFor(shape, ["en"])).toEqual([
    { values: [ex("single")] },
    { label: "Project graphs", values: [ex("a"), ex("b")] },
  ]);
  expect(searchGroupsFor(shape, ["nl"])[1].label).toBe("Projectgraphs");
});

test("searchGroupsFor - keeps them with sh:in, which only fills st:suggestedValues", async () => {
  const shape = await createShape(searchShape.replace(" .\n", " ; sh:in ( ex:x ) .\n"));
  expect(suggestedIriOptions(shape, ["en"]).values).toEqual([]);
  expect(searchGroupsFor(shape, ["en"])).toEqual([
    { values: [ex("single")] },
    { label: "Project graphs", values: [ex("a"), ex("b")] },
  ]);
});

test("searchGroupsFor - keeps the groups of every grouped shape", async () => {
  const shape = await createShape(
    `${searchShape}
    ex:property2 a sh:PropertyShape ; sh:path ex:imports ;
      st:searchValues ( [ rdfs:label "Other" ; rdf:value ( ex:d ) ] ) .`,
    "",
    ["property1", "property2"],
  );
  const labels = searchGroupsFor(shape, ["en"])
    .map((group) => group.label)
    .filter((label) => label !== undefined)
    .sort();
  expect(labels).toEqual(["Other", "Project graphs"]);
});
