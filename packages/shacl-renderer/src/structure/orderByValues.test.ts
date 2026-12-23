import { expect, test } from "vite-plus/test";
import {
  positionedByDate,
  sortByOrderPath,
  sortForView,
  writeOrder,
} from "@/structure/orderByValues.ts";
import { isWritablePath } from "@/structure/paths/isWritablePath.ts";
import { parsePathNode } from "@/structure/paths/parsePropertyPath.ts";
import { walkPropertyPath } from "@/structure/paths/walkPropertyPath.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { ex } from "@/helpers/namespaces.ts";

const prefixes = `
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    @prefix ex: <http://example.org/> .
`;

// ( ex:meta ex:position ) - a sequence path, so reads and writes go through an intermediate node.
async function sequencePath() {
  const shapesGraph = await parseRdf(
    `${prefixes}\nex:shape ex:orderBy ( ex:meta ex:position ) .`,
    "text/turtle",
  );
  const [quad] = shapesGraph.getQuads(ex("shape"), ex("orderBy"));
  return parsePathNode(quad.object, shapesGraph);
}

test("sortByOrderPath - sorts by each value's position, values without one last in input order", async () => {
  const dataGraph = await parseRdf(
    `${prefixes}
    ex:a ex:meta [ ex:position 3 ] .
    ex:b ex:meta [ ex:position 1 ] .
    ex:c ex:meta [ ex:position 2.5 ] .
    `,
    "text/turtle",
  );
  const path = await sequencePath();
  const values = [ex("none1"), ex("a"), ex("none2"), ex("b"), ex("c")];
  expect(sortByOrderPath(values, path, dataGraph).map((term) => term.value)).toEqual([
    ex("b").value,
    ex("c").value,
    ex("a").value,
    ex("none1").value,
    ex("none2").value,
  ]);
});

test("writeOrder - renumbers 1..n, replacing existing positions and inserting missing ones", async () => {
  const dataGraph = await parseRdf(
    `${prefixes}
    ex:a ex:meta [ ex:position 10 ] .
    ex:b ex:meta [ ex:position 20 ] .
    `,
    "text/turtle",
  );
  const path = await sequencePath();
  writeOrder([ex("b"), ex("c"), ex("a")], path, dataGraph);

  const positions = [ex("a"), ex("b"), ex("c")].map((value) =>
    walkPropertyPath(path, value, dataGraph).map((term) => term.value),
  );
  expect(positions).toEqual([["3"], ["1"], ["2"]]);
});

test("isWritablePath - only predicate, inverse and sequence paths", async () => {
  const shapesGraph = await parseRdf(
    `${prefixes}
    ex:inverse ex:orderBy [ sh:inversePath ex:position ] .
    ex:repeat ex:orderBy [ sh:zeroOrMorePath ex:position ] .
    `,
    "text/turtle",
  );
  const pathOf = (shape: string) =>
    parsePathNode(shapesGraph.getQuads(ex(shape), ex("orderBy"))[0].object, shapesGraph);
  expect(isWritablePath(await sequencePath())).toBe(true);
  expect(isWritablePath(pathOf("inverse"))).toBe(true);
  expect(isWritablePath(pathOf("repeat"))).toBe(false);
});

test("sortForView - without st:orderBy, alphabetically by label, as the locale sorts", async () => {
  const dataGraph = await parseRdf(prefixes, "text/turtle");
  const labels = new Map([
    [ex("a").value, "zebra"],
    [ex("b").value, "Émile"],
    [ex("c").value, "Book 10"],
    [ex("d").value, "Book 2"],
    [ex("e").value, "apple"],
  ]);
  const values = [ex("a"), ex("b"), ex("c"), ex("d"), ex("e")];
  const sorted = sortForView(values, undefined, dataGraph, (term) => labels.get(term.value)!, "en");
  expect(sorted.map((term) => labels.get(term.value))).toEqual([
    "apple",
    "Book 2",
    "Book 10",
    "Émile",
    "zebra",
  ]);
});

test("sortForView - by position first, then alphabetically between equal or missing positions", async () => {
  const dataGraph = await parseRdf(
    `${prefixes}
    ex:late ex:meta [ ex:position 2 ] .
    ex:earlyB ex:meta [ ex:position 1 ] .
    ex:earlyA ex:meta [ ex:position 1 ] .
    `,
    "text/turtle",
  );
  const path = await sequencePath();
  const label = (term: { value: string }) => term.value.replace(ex("").value, "");
  const values = [ex("noneB"), ex("late"), ex("earlyB"), ex("noneA"), ex("earlyA")];
  expect(sortForView(values, path, dataGraph, label, "en").map(label)).toEqual([
    "earlyA",
    "earlyB",
    "late",
    "noneA",
    "noneB",
  ]);
});

test("sortForView - a content language Intl does not know still sorts", async () => {
  const dataGraph = await parseRdf(prefixes, "text/turtle");
  const label = (term: { value: string }) => term.value.replace(ex("").value, "");
  expect(sortForView([ex("b"), ex("a")], undefined, dataGraph, label, "*").map(label)).toEqual([
    "a",
    "b",
  ]);
});

test("sortForView - descending: high positions first, missing positions still last", async () => {
  const dataGraph = await parseRdf(
    `${prefixes}
    ex:low ex:meta [ ex:position 1 ] .
    ex:highB ex:meta [ ex:position 2 ] .
    ex:highA ex:meta [ ex:position 2 ] .
    `,
    "text/turtle",
  );
  const path = await sequencePath();
  const label = (term: { value: string }) => term.value.replace(ex("").value, "");
  const values = [ex("none"), ex("low"), ex("highB"), ex("highA")];
  expect(sortForView(values, path, dataGraph, label, "en", true).map(label)).toEqual([
    "highA",
    "highB",
    "low",
    "none",
  ]);
});

// ex:startDate - a predicate path to a date.
async function datePath() {
  const shapesGraph = await parseRdf(
    `${prefixes}\nex:shape ex:orderBy ex:startDate .`,
    "text/turtle",
  );
  const [quad] = shapesGraph.getQuads(ex("shape"), ex("orderBy"));
  return parsePathNode(quad.object, shapesGraph);
}

test("sortByOrderPath - dates sort as dates: within one year, before year 1, with a time zone", async () => {
  const dataGraph = await parseRdf(
    `${prefixes}
    @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
    ex:august ex:startDate "2024-08-30"^^xsd:date .
    ex:april ex:startDate "2024-04-12"^^xsd:date .
    ex:ancient ex:startDate "-0383"^^xsd:gYear .
    ex:evening ex:startDate "2024-04-12T20:00:00+02:00"^^xsd:dateTime .
    ex:night ex:startDate "2024-04-12T19:30:00Z"^^xsd:dateTime .
    `,
    "text/turtle",
  );
  const path = await datePath();
  const values = [ex("august"), ex("night"), ex("april"), ex("evening"), ex("ancient")];
  // 20:00+02:00 is 18:00 UTC, before 19:30 UTC; the date itself is its first moment.
  expect(sortByOrderPath(values, path, dataGraph).map((term) => term.value)).toEqual([
    ex("ancient").value,
    ex("april").value,
    ex("evening").value,
    ex("night").value,
    ex("august").value,
  ]);
});

test("sortByOrderPath - xsd:gMonthDay sorts within the year, as a birthday does", async () => {
  const dataGraph = await parseRdf(
    `${prefixes}
    @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
    ex:december ex:startDate "--12-01"^^xsd:gMonthDay .
    ex:february ex:startDate "--02-29"^^xsd:gMonthDay .
    ex:june ex:startDate "--06-15"^^xsd:gMonthDay .
    `,
    "text/turtle",
  );
  const path = await datePath();
  const values = [ex("december"), ex("june"), ex("february")];
  expect(sortByOrderPath(values, path, dataGraph).map((term) => term.value)).toEqual([
    ex("february").value,
    ex("june").value,
    ex("december").value,
  ]);
});

test("positionedByDate - true for date positions, which dragging would overwrite; false for numbers", async () => {
  const dataGraph = await parseRdf(
    `${prefixes}
    @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
    ex:dated ex:startDate "2024-04-12"^^xsd:date .
    ex:numbered ex:startDate 3 .
    `,
    "text/turtle",
  );
  const path = await datePath();
  expect(positionedByDate([ex("numbered"), ex("dated")], path, dataGraph)).toBe(true);
  expect(positionedByDate([ex("numbered"), ex("none")], path, dataGraph)).toBe(false);
});
