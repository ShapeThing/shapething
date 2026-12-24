import { readFileSync } from "node:fs";
import type { NamedNode, Quad, Term } from "@rdfjs/types";
import { select, sh, type BCP47 } from "@shapething/shacl-renderer";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { declaredVisualisations } from "../data-model/graphRoles.ts";
import { resultVariables } from "../data-model/selectClause.ts";
import { iriToSegment } from "../data-model/prefixes.ts";
import { levelOf } from "../hierarchy/queries.ts";
import { hierarchiesOf } from "../hierarchy/roles.ts";
import { datasetPages } from "../owl/classLink.ts";
import { withLiteral } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { facetShapeOf } from "../hierarchy/facetShape.ts";
import { calendarColumnsOf, calendarData, calendarOf, openingDay } from "./calendarData.ts";
import { barsOf, columnsOf, scaleOf, seriesOf } from "./chartData.ts";
import { canMove, isPartOf, moveToFolder } from "./folders.ts";
import { shownData } from "./shownData.ts";
import { queryFunctions, usesLabelFunction } from "./labelFunction.ts";
import { matrixColumnsOf, matrixData, matrixOf } from "./matrixData.ts";
import { queryWithPrefixes } from "./queryWithPrefixes.ts";

const root = new URL("../../../", import.meta.url);
const base = "http://demo.manager.shapething.com/";
const parse = (path: string, name: string): Quad[] =>
  new Parser({ baseIRI: base + name })
    .parse(readFileSync(new URL(path, root), "utf8"))
    .map((quad) =>
      DataFactory.quad(
        quad.subject,
        quad.predicate,
        quad.object,
        DataFactory.namedNode(base + name),
      ),
    );
const storeOf = (quads: Quad[]) => {
  const store = RdfStore.createDefault();
  for (const quad of quads) store.addQuad(quad);
  return store;
};

const saved = parse("public/example/visualisations.ttl", "visualisations");
const queries = storeOf(saved);
const [hierarchy] = hierarchiesOf(
  storeOf(parse("src/manager/visualisations/visualisations.ttl", "shapes")),
);

test("folders and queries are one tree, the folders first", async () => {
  expect(declaredVisualisations(saved)?.value).toBe(`${base}visualisations`);
  const names = async (parent?: string) =>
    (
      await levelOf(
        queries,
        hierarchy!,
        "en",
        "",
        parent ? DataFactory.namedNode(`${base}visualisations#${parent}`) : undefined,
      )
    ).map(({ sortLabel }) => sortLabel);
  expect(await names()).toEqual(["Recipes", "Restaurants", "Recipes and restaurants per cuisine"]);
  expect(await names("recipes")).toEqual(["Nutrition", "Recipes per cuisine"]);
});

test("the example's queries find something, over all graphs or those of FROM", async () => {
  const dataset = storeOf(
    ["food/recipes", "food/cuisines", "restaurants/chefs"].flatMap((name) =>
      parse(`public/example/${name}.ttl`, name),
    ),
  );
  const run = (name: string, change = (query: string) => query) => {
    const node = DataFactory.namedNode(`${base}visualisations#${name}`);
    const text = queries.getQuads(node as NamedNode, sh("select"))[0]!.object.value;
    return select(
      change(queryWithPrefixes(queries, node, text)),
      dataset,
      {},
      {
        extensionFunctions: queryFunctions(dataset, ["en"]),
      },
    );
  };
  const perCuisine = await run("recipes-per-cuisine");
  expect(perCuisine.length).toBeGreaterThan(2);
  expect(Object.keys(perCuisine[0]!).sort()).toEqual(["cuisine", "name", "recipes"]);
  expect((await run("seats-per-restaurant")).length).toBeGreaterThan(2);
  expect((await run("energy-per-serving")).length).toBeGreaterThan(2);
  // Another graph has no recipes.
  const elsewhere = await run("energy-per-serving", (query) =>
    query.replace("food/recipes>", "food/cuisines>"),
  );
  expect(elsewhere).toEqual([]);
  expect(resultVariables("SELECT * { ?s ?p ?o }", perCuisine)).toEqual([]);
});

test("a found IRI has its page in the graph that describes it", () => {
  const dataset = storeOf(
    ["food/recipes", "food/cuisines", "restaurants/chefs", "kitchen"].flatMap((name) =>
      parse(`public/example/${name}.ttl`, name),
    ),
  );
  const first = (iri: string) => datasetPages(dataset, iri)[0];
  expect(first(`${base}id/cuisine/dutch`)).toEqual({
    graph: `${base}food/cuisines`,
    page: `/data/${iriToSegment(`${base}id/cuisine/dutch`, {})}`,
  });
  expect(first(`${base}kitchen#Recipe`)?.page).toBe(
    `/knowledge/managed/${iriToSegment(`${base}kitchen#Recipe`, {})}`,
  );
  expect(first("http://example.org/nowhere")).toBeUndefined();
});

test("an edit of a query's text leaves the data and the facets around it as they are", () => {
  const dataModel = {
    store: queries,
    dataModelIRI: DataFactory.namedNode(`${base}visualisations`),
    importedGraphIRIs: [],
    prefixes: {},
  } as unknown as DataModel;
  const query = DataFactory.namedNode(`${base}visualisations#energy-per-serving`);
  const before = shownData(dataModel);
  const edited = withLiteral(dataModel, query, sh("select"), "SELECT * { ?s ?p ?o }");
  expect(edited.store).not.toBe(dataModel.store);
  expect(shownData(edited)).toBe(before);
  const label = DataFactory.namedNode("http://www.w3.org/2000/01/rdf-schema#label");
  expect(shownData(withLiteral(edited, query, label, "Other"))).not.toBe(before);

  const shapes = storeOf(parse("src/manager/visualisations/visualisations.ttl", "shapes"));
  const [tree] = hierarchiesOf(shapes);
  expect(facetShapeOf(shapes, edited.store, tree!)).toBe(
    facetShapeOf(shapes, dataModel.store, tree!),
  );
});

const text = (value: string, language?: string) => DataFactory.literal(value, language);
const number = (value: number) => DataFactory.literal(value);
const found = (variables: string[], rows: Record<string, Term>[]) => ({
  variables,
  rows,
  describe: async () => RdfStore.createDefault(),
});

test("a chart's series are its queries, with the columns they name", () => {
  const chart = DataFactory.namedNode(`${base}visualisations#cuisines-chart`);
  expect(
    seriesOf(queries, chart).map(({ query, labelColumn, valueColumn }) => [
      query?.value.split("#")[1],
      labelColumn,
      valueColumn,
    ]),
  ).toEqual([
    ["recipes-per-cuisine", "name", "recipes"],
    ["restaurants-per-cuisine", "name", "restaurants"],
  ]);
});

test("columns: those named, or else the first with text and the first with numbers", () => {
  const result = found(
    ["id", "name", "seats", "stars"],
    [
      {
        id: DataFactory.namedNode("http://example.org/a"),
        name: text("A"),
        seats: number(3),
        stars: number(1),
      },
    ],
  );
  const none = { labelColumn: undefined, valueColumn: undefined };
  expect(columnsOf(result, none)).toEqual({ label: "name", value: "seats" });
  expect(columnsOf(result, { labelColumn: "id", valueColumn: "stars" })).toEqual({
    label: "id",
    value: "stars",
  });
  expect(columnsOf(result, { ...none, valueColumn: "price" })).toEqual({
    problem: "chart-no-column",
    column: "price",
  });
  expect(columnsOf(result, { ...none, valueColumn: "name" })).toEqual({
    problem: "chart-no-numbers",
  });
});

test("bars: the same label together, one a series has twice apart", () => {
  const columns = { label: "l", value: "v" };
  const bars = barsOf([
    {
      columns,
      rows: [
        { l: text("A"), v: number(4) },
        { l: text("B"), v: number(-1) },
        { l: text("B"), v: number(2) },
        { l: text("C") },
      ],
    },
    { columns, rows: [{ l: text("B", "en"), v: number(3) }] },
  ]);
  expect(bars.map(({ label, values }) => [label?.value, values])).toEqual([
    ["A", [4, undefined]],
    ["B", [-1, 3]],
    ["B", [2, undefined]],
  ]);
  const scale = scaleOf(bars);
  expect(scale.zero).toBe(0.2);
  expect(scale.bar(4)).toEqual({ start: 0.2, size: 0.8 });
  expect(scale.bar(-1)).toEqual({ start: 0, size: 0.2 });
});

test("a move puts a thing in one folder or none, and never a folder in itself", () => {
  const dataModel = {
    store: queries,
    dataModelIRI: DataFactory.namedNode(`${base}visualisations`),
    importedGraphIRIs: [],
    prefixes: {},
  } as unknown as DataModel;
  const node = (name: string) => DataFactory.namedNode(`${base}visualisations#${name}`);
  const query = node("energy-per-serving");
  const moved = moveToFolder(dataModel, query, node("restaurants"));
  const folders = (model: DataModel) =>
    model.store.getQuads(query, isPartOf).map(({ object }) => object.value);
  expect(folders(moved)).toEqual([node("restaurants").value]);
  expect(folders(moveToFolder(moved, query, undefined))).toEqual([]);
  // The page and the facets do not show it, so they stay as they are.
  expect(shownData(moved)).toBe(shownData(dataModel));

  const place = (key: string) => ({ key, term: query });
  const row = { key: "\u0000a\u0000b", parent: place("\u0000a") };
  expect(canMove(row, undefined)).toBe(true);
  expect(canMove(row, place("\u0000c"))).toBe(true);
  expect(canMove(row, place("\u0000a"))).toBe(false);
  expect(canMove(row, place("\u0000a\u0000b"))).toBe(false);
  expect(canMove(row, place("\u0000a\u0000b\u0000c"))).toBe(false);
  expect(canMove({ key: "\u0000a", parent: undefined }, undefined)).toBe(false);
});

test("a matrix: rows and columns by what they are, named by their Label column", async () => {
  const dataset = storeOf(
    [
      "food/recipes",
      "food/recipe-shapes",
      "food/ingredient-catalogue",
      "food/allergens",
      "food/allergen-shapes",
      "vocabulary-shapes",
    ].flatMap((name) => parse(`public/example/${name}.ttl`, name)),
  );
  const node = DataFactory.namedNode(`${base}visualisations#allergen-matrix`);
  const { query, ...settings } = matrixOf(queries, node);
  const text = queries.getQuads(query, sh("select"))[0]!.object.value;
  const rows = await select(
    queryWithPrefixes(queries, query!, text),
    dataset,
    {},
    {
      extensionFunctions: queryFunctions(dataset, ["en"]),
    },
  );
  const result = found(["recipe", "recipeLabel", "allergen", "allergenLabel", "ingredients"], rows);
  const columns = { rows: "recipe", columns: "allergen", values: "ingredients" };
  expect(settings).toEqual(columns);
  // Those it would find itself, too.
  expect(matrixColumnsOf(result, {})).toEqual(columns);

  const data = matrixData(result, columns, "en");
  if ("problem" in data) throw new Error(data.problem);
  const names = (headings: typeof data.rows) => headings.map(({ label }) => label?.value);
  // A recipe without allergens has a row, and makes no column.
  expect(names(data.rows)).toContain("Paella valenciana");
  expect(names(data.columns)).toEqual([...names(data.columns)].sort());
  const of = (headings: typeof data.rows, name: string) =>
    headings.find(({ label }) => label?.value === name)!.key;
  expect(data.cells.get(of(data.rows, "Tarte Tatin"))?.get(of(data.columns, "Milk"))).toBe(3);
  expect(data.most).toBe(3);
});

test("a matrix draws no value the query did not find", () => {
  const row = (r: string, c: string, v: number) => ({ r: text(r), c: text(c), v: number(v) });
  const columns = { rows: "r", columns: "c", values: "v" };
  const twice = found(["r", "c", "v"], [row("A", "X", 1), row("A", "X", 2)]);
  expect(matrixData(twice, columns, "en")).toEqual({
    problem: "matrix-cell-twice",
    vars: { row: "A", column: "X" },
  });
  expect(matrixColumnsOf(found(["r", "v"], [{ r: text("A"), v: number(1) }]), {})).toEqual({
    problem: "matrix-no-columns",
  });
});

test("st:label: by the label role of the shapes for a thing, in the language asked for", async () => {
  const dataset = storeOf([
    ...parse("public/example/food/recipes.ttl", "food/recipes"),
    ...parse("public/example/food/recipe-shapes.ttl", "food/recipe-shapes"),
  ]);
  const labels = async (languages: BCP47[]) =>
    (
      await select(
        `PREFIX st: <http://shapething.com/>
        SELECT (st:label(?thing) AS ?label) WHERE {
          VALUES ?thing { <${base}id/recipe/snert> <http://example.org/no-label> }
        }`,
        dataset,
        {},
        { extensionFunctions: queryFunctions(dataset, languages) },
      )
    ).map(({ label }) => label.value);
  expect((await labels(["nl"]))[0]).toBe("Snert");
  expect((await labels(["en"]))[0]).toBe("Snert (Dutch pea soup)");
  // Without a label, by its IRI.
  expect((await labels(["en"]))[1]).toMatch(/no.label/i);
});

test("a query that uses st:label is recognised, by whatever prefix", () => {
  const prefixed = (query: string) => `PREFIX x: <http://shapething.com/>\n${query}`;
  expect(usesLabelFunction(prefixed("SELECT (x:label (?a) AS ?b) { ?a ?p ?o }"))).toBe(true);
  expect(usesLabelFunction("SELECT (<http://shapething.com/label>(?a) AS ?b) {}")).toBe(true);
  expect(usesLabelFunction(prefixed("SELECT * { ?a x:label ?b }"))).toBe(false);
});

test("a calendar: an event for each row with a date", async () => {
  const dataset = storeOf(
    ["restaurants/events", "restaurants/event-model"].flatMap((name) =>
      parse(`public/example/${name}.ttl`, name),
    ),
  );
  const { query, ...settings } = calendarOf(
    queries,
    DataFactory.namedNode(`${base}visualisations#events-calendar`),
  );
  const saved = queries.getQuads(query, sh("select"))[0]!.object.value;
  const rows = await select(
    queryWithPrefixes(queries, query!, saved),
    dataset,
    {},
    {
      extensionFunctions: queryFunctions(dataset, ["nl"]),
    },
  );
  const result = found(["event", "eventLabel", "start", "end"], rows);
  const columns = calendarColumnsOf(result, settings);
  expect(columns).toEqual({ event: "event", start: "start", end: "end" });
  if ("problem" in columns) throw new Error(columns.problem);
  const { events, date, things } = calendarData(result, columns, "2026-12-25");
  expect(things).toHaveLength(rows.length);
  const objects = events.getQuads().map(({ object }) => object.value);
  expect(objects).toContain("Snertavond");
  // The first one, as there is none this month.
  expect(date).toBe("2027-01-15");
  expect(calendarColumnsOf(found(["a"], [{ a: text("A") }]), {})).toEqual({
    problem: "calendar-no-dates",
  });
});

test("a calendar opens where there is something", () => {
  const days = ["2027-03-02", "2027-01-15"];
  expect(openingDay(days, "2027-01-30")).toBe("2027-01-30");
  expect(openingDay(days, "2026-12-25")).toBe("2027-01-15");
  expect(openingDay(days, "2028-01-01")).toBe("2027-03-02");
  expect(openingDay([], "2028-01-01")).toBe("2028-01-01");
});
