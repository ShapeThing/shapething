import type { NamedNode } from "@rdfjs/types";
import { expect, test } from "vite-plus/test";
import { RdfStore } from "rdf-stores";
import { defaultEnvironment, type RawEnvironment } from "@/environment.ts";
import { ex, rdf, sh, st } from "@/helpers/namespaces.ts";
import { getRdfList } from "@/helpers/rdfList.ts";
import { generate } from "@/outputs/generate.ts";
import { jsToRdf } from "@/outputs/js-to-rdf.ts";
import { rdfToJs } from "@/outputs/rdf-to-js.ts";
import { shaclToType } from "@/outputs/shacl-to-type.ts";
import { resolveRdfSource } from "@/preprocess/resolveRdfSources.ts";
import { addListMemberShapes } from "@/preprocess/shapes.ts";
import { seedDefaultValues } from "@/structure/defaultValues.ts";
import { addListPathMemberShapes } from "@/structure/listPathMemberShapes.ts";
import { NodeUIElement } from "@/structure/NodeUIElement.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { validate } from "@/validation/validate.ts";
import { NO_WIDGETS } from "@/widgets/lookup.ts";

const PREFIXES = `
  @prefix ex: <http://example.org/> .
  @prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
`;
const SHAPES = `${PREFIXES}
  ex:Book a sh:NodeShape ; sh:property ex:authorsShape .
  ex:authorsShape
    sh:path ( ex:authors [ sh:zeroOrMorePath rdf:rest ] rdf:first ) ;
    sh:name "Authors" ; sh:datatype xsd:string ; sh:minCount 2 ; sh:maxCount 3 .
`;
const DATA = `${PREFIXES} ex:book ex:authors ( "b" "a" "b" ) .`;

const parse = (turtle: string) => resolveRdfSource(turtle, new Map(), undefined);
const shapesWithMembers = async (turtle = SHAPES) => {
  const shapesGraph = await parse(turtle);
  addListPathMemberShapes(shapesGraph);
  return shapesGraph;
};
const node = (shapesGraph: RdfStore, dataGraph: RdfStore) =>
  new NodeUIElement({
    widgetRegistry: NO_WIDGETS,
    shapesGraph,
    dataGraph,
    focusNode: ex("book"),
    nodeShapes: [ex("Book")],
  });
const bookOptions = { focusNode: ex("book"), nodeShapes: [ex("Book")] };
const listOf = (store: RdfStore) =>
  getRdfList(store.getQuads(ex("book"), ex("authors"))[0].object, store).map((term) => term.value);

test("a list path reads as a sh:memberShape property on the list", async () => {
  const dataGraph = await parse(DATA);
  const [property] = node(await shapesWithMembers(), dataGraph).children() as PropertyUIElement[];

  const [member] = property.get(sh("memberShape"));
  const memberPredicates = property.shapesGraph
    .getQuads(member)
    .map((quad) => quad.predicate.value);
  expect(memberPredicates).toEqual([sh("datatype").value]);
  expect(property.get(sh("minListLength"))).toBe(2);
  expect(property.get(sh("maxListLength"))).toBe(3);

  const heads = property.getObjects();
  expect(heads).toHaveLength(1);
  expect(getRdfList(heads[0], dataGraph).map((term) => term.value)).toEqual(["b", "a", "b"]);
  expect(property.valueNodes().map((term) => term.value)).toEqual(["b", "a"]);
});

test("validation still validates the shape as authored", async () => {
  const shapesGraph = await shapesWithMembers();
  const conforms = async (list: string) =>
    validate({
      focusNode: ex("book"),
      targetGraph: await parse(`${PREFIXES} ex:book ex:authors ${list} .`),
      shapeNode: ex("Book"),
      shapesGraph,
    });
  // Four members but three distinct ones: allowed by sh:maxCount 3, as SHACL 1.0 counts.
  expect(await conforms(`( "a" "b" "c" "a" )`)).toBe(true);
  expect(await conforms(`( "a" "a" )`)).toBe(false);
  expect(await conforms(`( "a" 1 )`)).toBe(false);
});

test("other paths, lists of lists and facet mode are left alone", async () => {
  const shapesGraph = await shapesWithMembers(`${PREFIXES}
    ex:onList sh:path ( [ sh:zeroOrMorePath rdf:rest ] rdf:first ) .
    ex:unwritable sh:path ( [ sh:oneOrMorePath ex:a ] [ sh:zeroOrMorePath rdf:rest ] rdf:first ) .
    ex:other sh:path ( ex:a [ sh:zeroOrMorePath rdf:rest ] ex:b ) .
    ex:nested sh:path ( ex:a [ sh:zeroOrMorePath rdf:rest ] rdf:first ) ; sh:memberShape [] .
  `);
  expect(shapesGraph.getQuads(null, st("memberShape"))).toHaveLength(0);

  const source = await parse(SHAPES);
  const environment = {
    ...defaultEnvironment,
    shapesGraph: source,
    dataGraph: RdfStore.createDefault(),
    scoresGraph: RdfStore.createDefault(),
  } as RawEnvironment;
  const facet = await addListMemberShapes({ ...environment, mode: "facet" });
  expect(facet.shapesGraph).toBe(source);
  const edit = await addListMemberShapes({ ...environment, mode: "edit" });
  expect((edit.shapesGraph as RdfStore).getQuads(null, st("memberShape"))).toHaveLength(1);
  // The caller's own store is not written to.
  expect(source.getQuads(null, st("memberShape"))).toHaveLength(0);
});

test("a sequence before the list is part of the path to it", async () => {
  const shapesGraph = await shapesWithMembers(`${PREFIXES}
    ex:Book sh:property [ sh:path ( ex:info ex:authors [ sh:zeroOrMorePath rdf:rest ] rdf:first ) ] .`);
  const dataGraph = await parse(`${PREFIXES} ex:book ex:info [ ex:authors ( "a" "b" ) ] .`);
  const [property] = node(shapesGraph, dataGraph).children() as PropertyUIElement[];
  expect(getRdfList(property.getObjects()[0], dataGraph)).toHaveLength(2);
});

test("sh:defaultValue values start one list together", async () => {
  const shapesGraph = await shapesWithMembers(
    `${SHAPES} ex:authorsShape sh:defaultValue "x", "y" .`,
  );
  const dataGraph = RdfStore.createDefault();
  seedDefaultValues(node(shapesGraph, dataGraph));
  expect(dataGraph.getQuads(ex("book"), ex("authors"))).toHaveLength(1);
  expect(listOf(dataGraph)).toEqual(["x", "y"]);
});

test("the tools read, write, type and generate it as an array", async () => {
  const js = await rdfToJs({ shapesGraph: SHAPES, dataGraph: DATA, ...bookOptions });
  expect(js).toEqual({ authors: ["b", "a", "b"] });

  const written = await jsToRdf({ shapesGraph: SHAPES, data: js, ...bookOptions });
  expect(listOf(written)).toEqual(["b", "a", "b"]);

  const types = await shaclToType({ shapesGraph: SHAPES, nodeShapes: [ex("Book") as NamedNode] });
  expect([...types.values()][0]).toContain("authors: string[];");

  const generated = await generate({ shapesGraph: SHAPES, seed: 1, ...bookOptions });
  expect(listOf(generated).length).toBeGreaterThanOrEqual(2);
  expect(generated.getQuads(null, rdf("rest"))).not.toHaveLength(0);
});
