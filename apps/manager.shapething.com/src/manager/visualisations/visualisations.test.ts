import { readFileSync } from "node:fs";
import type { Literal, NamedNode, Quad, Term } from "@rdfjs/types";
import { select, sh, type BCP47 } from "@shapething/shacl-renderer";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { declaredVisualisations } from "../data-model/graphRoles.ts";
import { resultVariables } from "../data-model/selectClause.ts";
import { iriToSegment } from "../data-model/prefixes.ts";
import { levelOf } from "../hierarchy/queries.ts";
import { hierarchiesOf, st } from "../hierarchy/roles.ts";
import { datasetPages } from "../owl/classLink.ts";
import { withLiteral } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { facetShapeOf } from "../hierarchy/facetShape.ts";
import { calendarColumns, calendarData, openingDay } from "./calendarData.ts";
import { barColumns, barsOf, scaleOf } from "./chartData.ts";
import {
  constructParts,
  constructResult,
  constructTable,
  hasFrom,
  SUBJECT,
} from "./constructTable.ts";
import { canMove, contentsOf, isPartOf, moveToFolder } from "./folders.ts";
import { galleryColumns, galleryData } from "./galleryData.ts";
import { mapColumns, mapData, mapNode, readColors } from "./mapData.ts";
import { guessColumns, inputsOf } from "./inputs.ts";
import { queryColumns } from "./queryColumns.ts";
import { queryFormOf, savedQuery, withQueryText } from "./queryText.ts";
import type { RunQuery } from "./runQuery.ts";
import { columnsOfTable, isProblem, mergeOf, seriesOf } from "./series.ts";
import { visualisationView } from "./shapes.ts";
import { shownData } from "./shownData.ts";
import {
  bindColumn,
  bindMerge,
  fillColumns,
  firstColumns,
  mergeRows,
  QUERY,
  MERGE,
  tableColumns,
  tableData,
  unbindQuery,
  writeColumns,
} from "./tableData.ts";
import { combineTable } from "./tableQuery.ts";
import { textsIn } from "./termText.ts";
import { firstPeriods, timelineData } from "./timelineData.ts";
import { timeLines, timeTicks, valueTicks } from "./timeSeriesData.ts";
import { queryFunctions, usesLabelFunction } from "./labelFunction.ts";
import { matrixColumns, matrixData } from "./matrixData.ts";
import { MAX_NODES, networkData } from "./networkData.ts";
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

const saved = parse(
  "public/example/visualisations/kitchen-figures.ttl",
  "visualisations/kitchen-figures",
);
const queries = storeOf(saved);
const [hierarchy] = hierarchiesOf(
  storeOf(parse("src/manager/visualisations/visualisations.ttl", "shapes")),
);

test("folders and queries are one tree, the folders first", async () => {
  expect(declaredVisualisations(saved)?.value).toBe(`${base}visualisations/kitchen-figures`);
  const names = async (parent?: string) =>
    (
      await levelOf(
        queries,
        hierarchy!,
        "en",
        "",
        parent
          ? DataFactory.namedNode(`${base}visualisations/kitchen-figures#${parent}`)
          : undefined,
      )
    ).map(({ sortLabel }) => sortLabel);
  expect(await names()).toEqual([
    "Recipes",
    "Restaurants",
    "Recipes and restaurants per cuisine",
    "What each cuisine has",
  ]);
  expect(await names("recipes")).toEqual([
    "Nutrition",
    "Recipes in pictures",
    "Recipes per cuisine",
    "Recipes with a photo",
  ]);
});

test("the example's queries find something, over all graphs or those of FROM", async () => {
  const dataset = storeOf(
    ["food/recipes/recipes", "food/cuisines/cuisines", "restaurants/chefs/chefs"].flatMap((name) =>
      parse(`public/example/${name}.ttl`, name),
    ),
  );
  const run = (name: string, change = (query: string) => query) => {
    const node = DataFactory.namedNode(`${base}visualisations/kitchen-figures#${name}`);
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
    query.replace("food/recipes/recipes>", "food/cuisines/cuisines>"),
  );
  expect(elsewhere).toEqual([]);
  expect(resultVariables("SELECT * { ?s ?p ?o }", perCuisine)).toEqual([]);
});

test("a found IRI has its page in the graph that describes it", () => {
  const dataset = storeOf(
    [
      "food/recipes/recipes",
      "food/cuisines/cuisines",
      "restaurants/chefs/chefs",
      "model/kitchen",
    ].flatMap((name) => parse(`public/example/${name}.ttl`, name)),
  );
  const first = (iri: string) => datasetPages(dataset, iri)[0];
  expect(first(`${base}id/cuisine/dutch`)).toEqual({
    graph: `${base}food/cuisines/cuisines`,
    page: `/data/${iriToSegment(`${base}id/cuisine/dutch`, {})}`,
  });
  expect(first(`${base}model/kitchen#Recipe`)?.page).toBe(
    `/knowledge/managed/${iriToSegment(`${base}model/kitchen#Recipe`, {})}`,
  );
  expect(first("http://example.org/nowhere")).toBeUndefined();
});

test("an edit of a query's text leaves the data and the facets around it as they are", () => {
  const dataModel = {
    store: queries,
    dataModelIRI: DataFactory.namedNode(`${base}visualisations/kitchen-figures`),
    importedGraphIRIs: [],
    prefixes: {},
  } as unknown as DataModel;
  const query = DataFactory.namedNode(`${base}visualisations/kitchen-figures#energy-per-serving`);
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

const textOf = textsIn(RdfStore.createDefault(), ["en"], "en");

test("a chart's series are its queries, with the columns they name", () => {
  const chart = DataFactory.namedNode(`${base}visualisations/kitchen-figures#cuisines-chart`);
  expect(
    seriesOf(queries, chart).map(({ query, columns }) => [
      query?.value.split("#")[1],
      columns.labelColumn,
      columns.valueColumn,
    ]),
  ).toEqual([
    ["recipes-per-cuisine", "name", "recipes"],
    ["restaurants-per-cuisine", "name", "restaurants"],
  ]);
});

test("columns: all that are needed, and in the result", () => {
  const result = found(["name", "seats"], [{ name: text("A"), seats: number(3) }]);
  const columns = { labelColumn: "name", valueColumn: "seats" };
  expect(barColumns(result, columns)).toEqual(columns);
  expect(barColumns(result, { labelColumn: "name" })).toEqual({ problem: "chart-not-mapped" });
  expect(barColumns(result, { ...columns, valueColumn: "price" })).toEqual({
    problem: "chart-no-column",
    vars: { column: "price" },
  });
  expect(barColumns(result, { ...columns, valueColumn: "name" })).toEqual({
    problem: "chart-no-numbers",
  });
});

test("bars: the same label together, one a series has twice apart", () => {
  const columns = { labelColumn: "l", valueColumn: "v" };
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
    dataModelIRI: DataFactory.namedNode(`${base}visualisations/kitchen-figures`),
    importedGraphIRIs: [],
    prefixes: {},
  } as unknown as DataModel;
  const node = (name: string) =>
    DataFactory.namedNode(`${base}visualisations/kitchen-figures#${name}`);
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
      "food/recipes/recipes",
      "food/recipes/recipe-shapes",
      "food/ingredients/ingredient-catalogue",
      "food/allergens/allergens",
      "food/allergens/allergen-shapes",
      "model/vocabulary-shapes",
    ].flatMap((name) => parse(`public/example/${name}.ttl`, name)),
  );
  const node = DataFactory.namedNode(`${base}visualisations/kitchen-figures#allergen-matrix`);
  const [{ query, columns }] = seriesOf(queries, node) as [ReturnType<typeof seriesOf>[number]];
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
  const checked = matrixColumns(result, columns);
  if (isProblem(checked)) throw new Error(checked.problem);
  const data = matrixData(result, checked, "en", textOf);
  if ("problem" in data) throw new Error(data.problem);
  const names = (headings: typeof data.rows) => headings.map(({ text }) => text);
  // A recipe without allergens has a row, and makes no column.
  expect(names(data.rows)).toContain("Paella valenciana");
  expect(names(data.columns)).toEqual([...names(data.columns)].sort());
  const of = (headings: typeof data.rows, name: string) =>
    headings.find(({ text }) => text === name)!.key;
  expect(data.cells.get(of(data.rows, "Tarte Tatin"))?.get(of(data.columns, "Milk"))).toBe(3);
  expect(data.most).toBe(3);
});

test("a matrix draws no value the query did not find", () => {
  const row = (r: string, c: string, v: number) => ({ r: text(r), c: text(c), v: number(v) });
  const columns = { rowColumn: "r", columnColumn: "c", valueColumn: "v" };
  const twice = found(["r", "c", "v"], [row("A", "X", 1), row("A", "X", 2)]);
  expect(matrixData(twice, columns, "en", textOf)).toEqual({
    problem: "matrix-cell-twice",
    vars: { row: "A", column: "X" },
  });
});

test("st:label: by the label role of the shapes for a thing, in the language asked for", async () => {
  const dataset = storeOf([
    ...parse("public/example/food/recipes/recipes.ttl", "food/recipes/recipes"),
    ...parse("public/example/food/recipes/recipe-shapes.ttl", "food/recipes/recipe-shapes"),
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
    ["restaurants/events/events", "restaurants/events/event-model"].flatMap((name) =>
      parse(`public/example/${name}.ttl`, name),
    ),
  );
  const [{ query, columns: chosen }] = seriesOf(
    queries,
    DataFactory.namedNode(`${base}visualisations/kitchen-figures#events-calendar`),
  ) as [ReturnType<typeof seriesOf>[number]];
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
  const columns = calendarColumns(result, chosen);
  if ("problem" in columns) throw new Error(columns.problem);
  const { events, date, things } = calendarData(result, columns, "2026-12-25", textOf);
  expect(things).toHaveLength(rows.length);
  const objects = events.getQuads().map(({ object }) => object.value);
  expect(objects).toContain("Snertavond");
  // The first one, as there is none this month.
  expect(date).toBe("2027-01-15");
  const none = found(["a"], [{ a: text("A") }]);
  expect(calendarColumns(none, { titleColumn: "a", startColumn: "a" })).toEqual({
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

// Runs a query over graphs of the example, as the app does over a folder.
const runOver = (graphs: string[]): RunQuery => {
  const dataset = storeOf(graphs.flatMap((name) => parse(`public/example/${name}.ttl`, name)));
  return async (query, languages) => {
    const construct = await constructParts(query);
    const rows = await select(
      construct?.select ?? query,
      dataset,
      {},
      { extensionFunctions: queryFunctions(dataset, languages) },
    );
    return {
      ...(construct
        ? constructTable(construct.make(rows), languages)
        : { variables: resultVariables(query, rows), rows }),
      describe: async () => dataset,
    };
  };
};

const shapesStore = storeOf(parse("src/manager/visualisations/visualisations.ttl", "shapes"));
const inputsFor = (series: string) =>
  inputsOf(
    shapesStore,
    DataFactory.namedNode(`http://shapething.com/manager/visualisations#${series}`),
  );
const short = (columns: Iterable<[string, string]>) =>
  Object.fromEntries([...columns].map(([path, column]) => [path.split("/").at(-1), column]));

test("every visualisation of the example has the columns the editor would fill in", async () => {
  const run = runOver([
    "food/recipes/recipes",
    "food/recipes/recipe-shapes",
    "food/cuisines/cuisines",
    "food/cuisines/cuisine-shapes",
    "food/ingredients/ingredient-catalogue",
    "food/allergens/allergens",
    "food/allergens/allergen-shapes",
    "restaurants/chefs/chefs",
    "restaurants/chefs/chef-shapes",
    "restaurants/events/events",
    "restaurants/events/event-model",
    "restaurants/guests/guests",
    "restaurants/guests/guest-model",
    "restaurants/chefs/careers",
    "restaurants/chefs/career-model",
    "model/vocabulary-shapes",
  ]);
  for (const [name, shape] of [
    ["seats-chart", "barSeries"],
    ["cuisines-chart", "barSeries"],
    ["guests-chart", "timeLines"],
    ["guests-takeaway-chart", "timeLines"],
    ["allergen-matrix", "matrixCells"],
    ["events-calendar", "calendarEvents"],
    ["careers-timeline", "timelinePeriods"],
    ["chefs-network", "networkLines"],
  ] as const) {
    const chart = DataFactory.namedNode(`${base}visualisations/kitchen-figures#${name}`);
    for (const { query, columns } of seriesOf(queries, chart)) {
      const full = queryWithPrefixes(queries, query!, savedQuery(queries, query!)!.text);
      const read = await queryColumns(full, await run(full, ["en"]), run);
      expect(short(guessColumns(inputsFor(shape), read)), name).toEqual(columns);
    }
  }
});

test("a guess goes by role first, then by the kind of values", async () => {
  const prefixes = `PREFIX ex: <http://example.org/>
PREFIX schema: <https://schema.org/>
PREFIX shui: <http://www.w3.org/ns/shacl-ui/>
PREFIX sh: <http://www.w3.org/ns/shacl#>
`;
  const dataset = storeOf(
    new Parser().parse(`${prefixes}
      [] sh:path ex:called ; shui:propertyRole shui:LabelRole .
      ex:a ex:called "A" ; ex:city "Utrecht" ; ex:changed "2026-02-01"^^<http://www.w3.org/2001/XMLSchema#date> ;
        ex:opened "2026-01-01"^^<http://www.w3.org/2001/XMLSchema#date> ; ex:size 3 .`),
  );
  const run: RunQuery = async (query) => {
    const rows = await select(query, dataset);
    return { variables: resultVariables(query, rows), rows, describe: async () => dataset };
  };
  const guess = async (series: string, query: string) => {
    const full = prefixes + query;
    return short(
      guessColumns(inputsFor(series), await queryColumns(full, await run(full, []), run)),
    );
  };
  // Not the city, the first text: what ex:called finds has the role of a label, also through STR().
  expect(
    await guess(
      "barSeries",
      "SELECT ?city (STR(?x) AS ?n) ?size { ?a ex:city ?city ; ex:called ?x ; ex:size ?size }",
    ),
  ).toEqual({ labelColumn: "n", valueColumn: "size" });
  // An end that is not required is not just any second date.
  expect(
    await guess(
      "calendarEvents",
      "SELECT ?a ?city ?opened ?changed { ?a ex:city ?city ; ex:opened ?opened ; ex:changed ?changed }",
    ),
  ).toEqual({ titleColumn: "city", startColumn: "opened", thingColumn: "a" });
  // A count is not of what it counts.
  expect(
    await guess(
      "barSeries",
      "SELECT ?city (COUNT(?x) AS ?n) { ?a ex:city ?city ; ex:called ?x } GROUP BY ?city",
    ),
  ).toEqual({ labelColumn: "city", valueColumn: "n" });
});

test("a CONSTRUCT query is a table with a column for each predicate", async () => {
  const query = `PREFIX ex: <http://example.org/> # SELECT
CONSTRUCT { ?s ex:name ?n ; ex:tag ?t . [] ex:of ?s } FROM <http://example.org/g>
WHERE { ?s ex:called ?n ; ex:tagged ?t }`;
  expect(hasFrom(query)).toBe(true);
  expect(hasFrom("CONSTRUCT WHERE { ?s ?p ?o }")).toBe(false);
  expect(hasFrom("CONSTRUCT { ?s ?p ?o } { { SELECT * { ?s ?p ?o } } }")).toBe(false);
  expect(queryFormOf(query).value).toBe(sh("construct").value);
  expect(queryFormOf("SELECT * { ?construct ?p 'CONSTRUCT {}' }").value).toBe(sh("select").value);
  const parts = (await constructParts(query))!;
  expect(parts.select).toContain("SELECT ?s ?n ?t  FROM <http://example.org/g>");
  const s = DataFactory.namedNode("http://example.org/s");
  const row = (n: Term, t: string) => ({ s, n, t: text(t) });
  const quads = parts.make([row(text("Cheese", "en"), "x"), row(text("Kaas", "nl"), "y")]);
  const { variables, rows } = constructTable(quads, ["nl"]);
  const ex = (name: string) => `http://example.org/${name}`;
  expect(variables).toEqual([SUBJECT, ex("name"), ex("tag"), ex("of")]);
  // Both tags, and the name in one language; and what is of ?s, one for each row.
  expect(rows.filter((each) => each[SUBJECT]!.equals(s))).toHaveLength(2);
  expect(rows[0]![ex("name")]!.value).toBe("Kaas");
  expect(rows).toHaveLength(4);
  expect((await constructParts("CONSTRUCT WHERE { ?s ?p ?o }"))!.select).toBe(
    "SELECT ?s ?p ?o WHERE { ?s ?p ?o }",
  );
});

test("values of a CONSTRUCT query are only together when something says so", () => {
  const iri = (name: string) => DataFactory.namedNode(`http://example.org/${name}`);
  const quads = [
    [iri("a"), iri("name"), text("A")],
    [iri("a"), iri("month"), text("1")],
    [iri("a"), iri("month"), text("2")],
    [iri("a"), iri("guests"), number(10)],
    [iri("a"), iri("guests"), number(20)],
    [iri("a"), iri("guests"), number(30)],
  ].map(([s, p, o]) => DataFactory.quad(s as Quad["subject"], p as NamedNode, o as Quad["object"]));
  const { rows, rowsOf } = constructTable(quads, []);
  const [name, months, guests] = [iri("name").value, iri("month").value, iri("guests").value];
  expect(rows).toHaveLength(5);
  expect(rows.some((row) => row[months] && row[guests])).toBe(false);
  expect(rowsOf!([months, guests])).toEqual({ subject: iri("a"), unpaired: [months, guests] });
  // What is not drawn doesn't matter: a row for each number, none twice.
  const drawn = rowsOf!([name, guests]) as Record<string, Term>[];
  expect(drawn.map((row) => [row[name]?.value, row[guests]?.value])).toEqual([
    ["A", "10"],
    ["A", "20"],
    ["A", "30"],
  ]);
});

test("a calendar is offered days, not months", () => {
  const months = { name: "m", values: [month("2026-01")], roles: [st("StartDateRole").value] };
  expect(short(guessColumns(inputsFor("calendarEvents"), [months]))).toEqual({});
  expect(short(guessColumns(inputsFor("timeLines"), [months]))).toEqual({ timeColumn: "m" });
});

test("a query's text is in the property for its kind", () => {
  const query = DataFactory.namedNode(`${base}visualisations/kitchen-figures#events`);
  const dataModel = {
    store: queries,
    dataModelIRI: DataFactory.namedNode(`${base}visualisations/kitchen-figures`),
    importedGraphIRIs: [],
    prefixes: {},
  } as unknown as DataModel;
  const next = withQueryText(dataModel, query, "CONSTRUCT WHERE { ?s ?p ?o }");
  expect(next.store.getQuads(query, sh("select"))).toHaveLength(0);
  expect(savedQuery(next.store, query)?.form.value).toBe(sh("construct").value);
  expect(shownData(next)).toBe(shownData(dataModel));
});

const month = (value: string) =>
  DataFactory.literal(value, DataFactory.namedNode("http://www.w3.org/2001/XMLSchema#gYearMonth"));

test("a time series: a line for each thing, its points in the order of time", () => {
  const columns = { timeColumn: "t", valueColumn: "v", lineColumn: "l" };
  const row = (t: string, l: string, v: number) => ({ t: month(t), l: text(l), v: number(v) });
  const result = found(
    ["t", "l", "v"],
    [row("2026-02", "A", 2), row("2026-01", "A", 1), row("2026-01", "B", 5)],
  );
  const data = timeLines(result, columns, textOf);
  if (isProblem(data)) throw new Error(data.problem);
  expect(data.precision).toBe("month");
  expect(
    data.lines.map(({ name, points }) => [name?.value, points.map(({ value }) => value)]),
  ).toEqual([
    ["A", [1, 2]],
    ["B", [5]],
  ]);
  // Without the column for the lines two values are at one time.
  expect(timeLines(result, { ...columns, lineColumn: undefined }, textOf)).toEqual({
    problem: "time-series-twice",
    vars: { time: "January 2026" },
  });
});

test("the axes of a time series have round values and whole times", () => {
  expect(valueTicks([3, 97])).toEqual([0, 20, 40, 60, 80, 100]);
  expect(valueTicks([0.1, 0.3])).toEqual([0, 0.1, 0.2, 0.3]);
  expect(valueTicks([1000, 1009])).toEqual([1000, 1002, 1004, 1006, 1008, 1010]);
  expect(valueTicks([-4, 4])).toEqual([-4, -2, 0, 2, 4]);
  expect(valueTicks([0])).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  const ticks = (from: string, to: string, precision: "day" | "month" | "year" | "minute") =>
    timeTicks(Date.parse(from), Date.parse(to), precision).map(({ at }) =>
      new Date(at).toISOString().slice(0, 16),
    );
  expect(ticks("2026-01-01", "2026-11-01", "month")).toEqual(
    ["01", "03", "05", "07", "09", "11"].map((each) => `2026-${each}-01T00:00`),
  );
  expect(ticks("2026-01-15", "2026-03-20", "month")).toEqual([
    "2026-02-01T00:00",
    "2026-03-01T00:00",
  ]);
  expect(ticks("1995-01-01", "2026-01-01", "year")).toHaveLength(7);
  expect(ticks("2026-01-01", "2026-01-01", "year")).toEqual(["2026-01-01T00:00"]);
  expect(ticks("2026-01-01T10:10:00Z", "2026-01-01T12:05:00Z", "minute")).toEqual(
    ["10:15", "10:30", "10:45", "11:00", "11:15", "11:30", "11:45", "12:00"].map(
      (each) => `2026-01-01T${each}`,
    ),
  );
});

test("a timeline: a bar for each row, to the end of the year or month it ends in", () => {
  const time = (value: string, type: string) =>
    DataFactory.literal(value, DataFactory.namedNode(`http://www.w3.org/2001/XMLSchema#${type}`));
  const row = (t: string, s?: Term, e?: Term, l?: string) =>
    ({ t: text(t), ...(s && { s }), ...(e && { e }), ...(l && { l: text(l) }) }) as Record<
      string,
      Term
    >;
  const result = found(
    ["t", "s", "e", "l"],
    [
      row("later", time("1900", "gYear"), time("1910", "gYear"), "x"),
      row("other", time("1920-05", "gYearMonth"), undefined, "y"),
      row("first", time("1850-03-01", "date"), time("1850-03-01", "date"), "x"),
      row("backwards", time("1910", "gYear"), time("1900", "gYear"), "x"),
      row("no start", undefined, time("1900", "gYear"), "z"),
      row("to come", time("2030", "gYear"), undefined, "y"),
    ],
  );
  const now = Date.UTC(2026, 0, 1);
  const columns = { titleColumn: "t", startColumn: "s", endColumn: "e", laneColumn: "l" };
  const data = timelineData(result, columns, now);
  if (isProblem(data)) throw new Error(data.problem);
  expect(
    data.lanes.map(({ name, periods }) => [name?.value, periods.map((p) => p.title?.value)]),
  ).toEqual([
    ["x", ["first", "later"]],
    ["y", ["other", "to come"]],
  ]);
  const [first, later] = data.lanes[0]!.periods;
  expect(first!.to - first!.from).toBe(24 * 60 * 60 * 1000);
  expect(later!.to).toBe(Date.UTC(1911, 0, 1));
  // Without an end until now, unless it is still to come.
  const [other, toCome] = data.lanes[1]!.periods;
  expect(other).toMatchObject({ isOngoing: true, to: now });
  expect(toCome).toMatchObject({ isOngoing: false, to: Date.UTC(2031, 0, 1) });
  expect(data).toMatchObject({ backwards: 1, precision: "day", from: first!.from, to: toCome!.to });
  expect(firstPeriods(data.lanes, 3).map(({ periods }) => periods.length)).toEqual([2, 1]);
  expect(firstPeriods(data.lanes, 2)).toHaveLength(1);

  // No column for the end: as long as the start is precise, and nothing goes on.
  const starts = timelineData(result, { titleColumn: "t", startColumn: "s" }, now);
  if (isProblem(starts)) throw new Error(starts.problem);
  expect(starts.lanes).toHaveLength(1);
  expect(starts.lanes[0]!.periods.some(({ isOngoing }) => isOngoing)).toBe(false);
  expect(timelineData(result, { titleColumn: "t", startColumn: "t" }, now)).toEqual({
    problem: "timeline-no-dates",
  });
});

test("a gallery: a card for each row, in the order of the query", () => {
  const thing = DataFactory.namedNode("http://example.org/b");
  const rows = [
    { l: text("B"), i: text("https://example.org/b.jpg"), t: thing },
    { l: text("A"), i: text("no image") },
    { t: thing },
  ] as Record<string, Term>[];
  const columns = { labelColumn: "l", depictionColumn: "i", thingColumn: "t" };
  expect(galleryColumns(found(["l", "i", "t"], rows), columns)).toEqual(columns);
  const { cards, things } = galleryData({ rows }, columns, textOf, 10);
  const values = (name: string) =>
    cards
      .getQuads(null, DataFactory.namedNode(`urn:manager:gallery:${name}`))
      .map(({ object }) => object.value);
  expect(values("label")).toEqual(["B", "A", "–"]);
  expect(values("index")).toEqual(["0", "1", "2"]);
  expect(values("depiction")).toEqual(["https://example.org/b.jpg"]);
  expect(things).toEqual([thing, thing]);
  expect(galleryData({ rows }, columns, textOf, 2).things).toHaveLength(1);
});

test("a network: one line for two things, however many rows are about them", () => {
  const row = (f?: string, t?: string, r?: string) =>
    ({ ...(f && { f: text(f) }), ...(t && { t: text(t) }), ...(r && { r: text(r) }) }) as Record<
      string,
      Term
    >;
  const columns = { fromColumn: "f", toColumn: "t", relationColumn: "r" };
  const read = (rows: Record<string, Term>[]) =>
    networkData(found(["f", "t", "r"], rows), columns, textOf);
  const data = read([
    row("a", "b", "knows"),
    row("a", "b", "likes"),
    row("b", "a", "knows"),
    row("a", "a", "is"),
    row("c"),
  ]);
  if (isProblem(data)) throw new Error(data.problem);
  expect(data.nodes.map((node) => node.text)).toEqual(["a", "b", "c"]);
  expect(data.lines).toHaveLength(2);
  expect(data.lines[0]).toMatchObject({
    forward: new Set(["knows", "likes"]),
    backward: new Set(["knows"]),
    isForward: true,
    isBackward: true,
  });
  expect(data.lines[1]).toMatchObject({ from: '"a', to: '"a', isBackward: false });
  expect(read(Array.from({ length: MAX_NODES + 1 }, (_, i) => row(String(i))))).toMatchObject({
    problem: "network-too-large",
  });
});

test("every visualisation and query has a shape its page is shown through", () => {
  for (const name of [
    "seats-chart",
    "guests-chart",
    "allergen-matrix",
    "events-calendar",
    "careers-timeline",
    "restaurants-map",
    "recipes-gallery",
    "chefs-network",
    "allergens-table",
    "cuisines-table",
  ]) {
    const view = visualisationView(
      queries,
      DataFactory.namedNode(`${base}visualisations/kitchen-figures#${name}`),
    );
    expect(view, name).toBeDefined();
    expect(shapesStore.getQuads(view!, sh("property")), name).toHaveLength(2);
  }
  const query = DataFactory.namedNode(`${base}visualisations/kitchen-figures#events`);
  expect(visualisationView(queries, query)?.value).toMatch(/#queryView$/);
});

test("a query's page has the visualisations it is in, and its form does not", () => {
  const usedIn = shapesStore
    .getQuads(null, sh("name"))
    .filter(({ object }) => object.value === "Used in")
    .map(({ subject }) => subject);
  expect(usedIn).toHaveLength(1);
  const holders = shapesStore.getQuads(null, sh("property"), usedIn[0]);
  expect(holders.map(({ subject }) => subject.value.split("#")[1])).toEqual(["queryView"]);
  expect(shapesStore.getQuads(holders[0]!.subject, sh("targetClass"))).toHaveLength(0);
});

test("values read as what they are called, and dates as the language writes them", () => {
  const dataset = storeOf([
    ...parse("public/example/food/recipes/recipes.ttl", "food/recipes/recipes"),
    ...parse("public/example/food/recipes/recipe-shapes.ttl", "food/recipes/recipe-shapes"),
    ...new Parser().parse(
      `<http://example.org/a> <http://www.w3.org/2004/02/skos/core#prefLabel> "Een"@nl, "One"@en .`,
    ),
  ]);
  const read = textsIn(dataset, ["nl"], "nl");
  const of = (value: string, type: string) =>
    read(
      DataFactory.literal(value, DataFactory.namedNode(`http://www.w3.org/2001/XMLSchema#${type}`)),
    );
  expect(read(DataFactory.namedNode(`${base}id/recipe/snert`))).toBe("Snert");
  // Without a shape for it, as at an endpoint.
  expect(read(DataFactory.namedNode("http://example.org/a"))).toBe("Een");
  expect(of("2026-03-05", "date")).toBe("5 maart 2026");
  expect(of("2026-03", "gYearMonth")).toBe("maart 2026");
  expect(of("2026", "gYear")).toBe("2026");
  expect(of("2026-03-05", "string")).toBe("2026-03-05");
});

test("a matrix has its columns that are dates in the order of time", () => {
  const row = (at: string) => ({ r: text("A"), c: month(at), v: number(1) });
  const result = found(["r", "c", "v"], ["2026-04", "2025-12", "2026-01"].map(row));
  const columns = { rowColumn: "r", columnColumn: "c", valueColumn: "v" };
  const data = matrixData(result, columns, "en", textOf);
  if ("problem" in data) throw new Error(data.problem);
  expect(data.columns.map(({ text }) => text)).toEqual([
    "December 2025",
    "January 2026",
    "April 2026",
  ]);
});

test("a guess for a changed query leaves the columns it still has", () => {
  const column = (name: string, value: Term, names?: string) => ({
    name,
    values: [value],
    roles: [],
    names,
  });
  const path = (name: string) => `http://shapething.com/${name}`;
  const bars = [column("city", text("A")), column("name", text("B")), column("size", number(1))];
  // Not the first text for the label, but what was chosen.
  expect(
    short(guessColumns(inputsFor("barSeries"), bars, new Map([[path("labelColumn"), "name"]]))),
  ).toEqual({ labelColumn: "name", valueColumn: "size" });
  // The names of a thing that is kept.
  const thing = DataFactory.namedNode("http://example.org/a");
  const cells = [
    column("r", thing),
    column("rName", text("A"), "r"),
    column("c", thing),
    column("n", number(1)),
  ];
  const kept = new Map([
    [path("rowColumn"), "r"],
    [path("columnColumn"), "c"],
  ]);
  expect(short(guessColumns(inputsFor("matrixCells"), cells, kept))).toEqual({
    rowColumn: "r",
    rowNameColumn: "rName",
    columnColumn: "c",
    valueColumn: "n",
  });
});

const tableRun = runOver([
  "food/recipes/recipes",
  "food/recipes/recipe-shapes",
  "food/ingredients/ingredient-catalogue",
  "food/allergens/allergens",
  "food/allergens/allergen-shapes",
]);

test("a table: the chosen columns in their order, the rows in that of the query", async () => {
  const term = DataFactory.namedNode(`${base}visualisations/kitchen-figures#allergens-table`);
  const [{ query, shown }] = seriesOf(queries, term) as [ReturnType<typeof seriesOf>[number]];
  const full = queryWithPrefixes(queries, query!, savedQuery(queries, query!)!.text);
  const result = await tableRun(full, ["en"]);
  // What the editor starts with has the same columns: not the name of the recipe.
  const read = await queryColumns(full, result, tableRun);
  expect(firstColumns(read).sort()).toEqual(shown.map(({ column }) => column).sort());

  const columns = tableColumns(result, shown, ["nl"]);
  if ("problem" in columns) throw new Error(columns.problem);
  expect(columns.columns.map(({ label }) => label)).toEqual(["Recept", "Allergenen", "Aantal"]);
  const { rows, things } = tableData(
    result,
    columns,
    () => "Called",
    (name) => name,
  );
  expect(things).toHaveLength(result.rows.length);
  const first = DataFactory.namedNode("urn:manager:table:column-0");
  const ordered = rows
    .getQuads(null, first)
    .sort((a, b) => a.subject.value.localeCompare(b.subject.value));
  expect(ordered.map(({ object }) => object.value)).toEqual(
    result.rows.map(({ recipe }) => recipe!.value),
  );
  expect(tableColumns({ variables: ["a"] }, shown, [])).toMatchObject({
    problem: "chart-no-column",
  });
  expect(tableColumns(result, [], [])).toEqual({ problem: "chart-not-mapped" });
});

// A query of a table, with the columns of the table its own ones are in.
const tablePart = (
  name: string,
  text: string | undefined,
  columns: Record<number, string>,
  mergeColumn?: string,
) => ({
  node: DataFactory.blankNode("table"),
  query: DataFactory.namedNode(`${base}visualisations/kitchen-figures#${name}`),
  columns: {},
  text,
  shown: Object.entries(columns).map(([index, column]) => ({
    index: Number(index),
    column,
    name: column,
    labels: [],
  })),
  mergeColumn,
});
const textOfQuery = (name: string) => {
  const query = DataFactory.namedNode(`${base}visualisations/kitchen-figures#${name}`);
  return queryWithPrefixes(queries, query, savedQuery(queries, query)!.text);
};

test("a table has every row of all its queries, those of one after those of another", async () => {
  const allergens = textOfQuery("allergens-per-recipe");
  // With a FROM, which a subquery can't have.
  const energy = textOfQuery("energy-per-serving");
  const { series, problems } = combineTable([
    tablePart("allergens-per-recipe", allergens, { 0: "recipe", 2: "allergens" }),
    tablePart("energy-per-serving", energy, { 0: "recipe", 1: "energy" }),
  ]);
  expect(problems).toEqual([]);
  const [{ text, shown }] = series as [(typeof series)[number]];
  expect(shown.map(({ name }) => name)).toEqual(["recipe", "energy", "allergens"]);
  const { rows, variables } = await tableRun(text!, ["en"]);
  expect(variables).toEqual(shown.map(({ column }) => column));
  const [one, other] = [await tableRun(allergens, ["en"]), await tableRun(energy, ["en"])];
  const values = (found: Record<string, Term>[], columns: string[]) =>
    found.map((row) => columns.map((column) => row[column]?.value));
  expect(values(rows, variables)).toEqual([
    ...values(one.rows, ["recipe", "none", "allergens"]),
    ...values(other.rows, ["recipe", "energy", "none"]),
  ]);
});

test("queries of a table keep their own prefixes, blank nodes and several rows for one thing", async () => {
  const dataset = storeOf(
    new Parser().parse(`<http://a.org/x> <http://a.org/p> "1", "2", "2 ex:p _:b" .
      <http://b.org/x> <http://b.org/p> "3" .`),
  );
  const { series } = combineTable([
    tablePart(
      "a",
      `PREFIX ex: <http://a.org/>\nSELECT * WHERE { ?s ex:p ?v . _:b ex:p ?v } # all`,
      {
        0: "v",
      },
    ),
    tablePart(
      "b",
      `PREFIX ex: <http://b.org/>\nSELECT ?v ("ex:p _:b" AS ?t) { _:b ex:p ?v } LIMIT 1`,
      { 0: "v", 1: "t" },
    ),
  ]);
  const rows = await select(series[0]!.text!, dataset);
  expect(rows.map((row) => row.table_column_0!.value).sort()).toEqual([
    "1",
    "2",
    "2 ex:p _:b",
    "3",
  ]);
  expect(rows.at(-1)!.table_column_1!.value).toBe("ex:p _:b");
});

test("a query that can't be in a table with others is left out, and said", () => {
  const good = tablePart("good", "SELECT ?a { ?a ?b ?c }", { 0: "a" });
  const problemsOf = (text: string | undefined, columns: Record<number, string> = { 0: "a" }) => {
    const { series, problems } = combineTable([good, tablePart("bad", text, columns)]);
    // The one that is left runs as it is.
    if (problems.length > 0) expect(series).toEqual([good]);
    return problems.map(({ problem }) => problem.problem);
  };
  expect(problemsOf(undefined)).toEqual(["chart-no-query"]);
  expect(problemsOf("CONSTRUCT { ?a ?b ?c } WHERE { ?a ?b ?c }")).toEqual(["table-no-select"]);
  expect(problemsOf("SELECT ?a FROM <a:a> FROM <a:b> { ?a ?b ?c }")).toEqual([
    "table-not-combined",
  ]);
  expect(problemsOf("SELECT ?a FROM NAMED <a:a> { ?a ?b ?c }")).toEqual(["table-not-combined"]);
  expect(problemsOf("SELECT ?b { ?a ?b ?c }")).toEqual(["chart-no-column"]);
  expect(problemsOf("SELECT ?a { ?a ?b ?c }", {})).toEqual(["table-query-unused"]);
  expect(problemsOf("SELECT ?a FROM <a:a> { ?a ?b ?c }")).toEqual([]);
  // By itself it says which graphs it is over in its own way.
  const alone = tablePart("alone", "SELECT ?a FROM <a:a> FROM <a:b> { ?a ?b ?c }", { 0: "a" });
  expect(combineTable([alone])).toEqual({ series: [alone], problems: [] });
});

test("a table keeps every row of a SELECT query, also when two are the same", () => {
  const same = { rows: [{ a: text("A") }, { a: text("A") }] };
  const { rows } = tableData(same, { columns: [{ column: "a", name: "a" }] }, textOf, String);
  expect(new Set(rows.getQuads().map(({ subject }) => subject.value)).size).toBe(2);
});

test("a table merges rows of different queries with the same value in the columns it merges on", async () => {
  const recipes = textOfQuery("recipes-per-cuisine");
  const restaurants = textOfQuery("restaurants-per-cuisine");
  const run = runOver([
    "food/recipes/recipes",
    "food/recipes/recipe-shapes",
    "restaurants/chefs/chefs",
  ]);
  const { series } = combineTable([
    tablePart("recipes-per-cuisine", recipes, { 0: "cuisine", 1: "recipes" }, "cuisine"),
    tablePart(
      "restaurants-per-cuisine",
      restaurants,
      { 0: "cuisine", 2: "restaurants" },
      "cuisine",
    ),
  ]);
  const { rows } = await run(series[0]!.text!, ["en"]);
  const merged = mergeRows(rows);
  const cuisines = rows.map((row) => row.table_column_0!.value);
  expect(new Set(cuisines).size).toBeLessThan(cuisines.length);
  expect(merged.map((row) => row.table_column_0![0]!.value)).toEqual([...new Set(cuisines)]);
  expect(merged.some((row) => row.table_column_1 && row.table_column_2)).toBe(true);
});

test("rows of a table are only merged when it is known what belongs together", () => {
  const row = (query: number, on: string | undefined, cells: Record<string, string>) => ({
    [QUERY]: number(query),
    ...(on && { [MERGE]: text(on) }),
    ...Object.fromEntries(Object.entries(cells).map(([name, value]) => [name, text(value)])),
  });
  const merge = (rows: Record<string, Term>[]) =>
    mergeRows(rows).map(({ [QUERY]: _query, [MERGE]: _merge, ...cells }) =>
      Object.fromEntries(
        Object.entries(cells).map(([name, all]) => [name, all.map(({ value }) => value).join()]),
      ),
    );
  const [a, a2] = [row(0, "x", { a: "1" }), row(0, "x", { a: "2" })];
  const [b, b2] = [row(1, "x", { b: "3" }), row(1, "x", { b: "4" })];
  expect(merge([a, b])).toEqual([{ a: "1", b: "3" }]);
  // Those of one query stay apart, each with the one row of the other.
  expect(merge([a, a2, b])).toEqual([
    { a: "1", b: "3" },
    { a: "2", b: "3" },
  ]);
  // No made-up pairs.
  expect(merge([a, a2, b, b2])).toHaveLength(4);
  expect(merge([row(0, undefined, { a: "1" }), row(1, undefined, { b: "3" })])).toHaveLength(2);
  // Nothing is lost when both fill a column.
  expect(merge([a, row(1, "x", { a: "2" })])).toEqual([{ a: "1,2" }]);
});

test("rows are merged on columns the table does not show, which can be called differently", async () => {
  const dataset = storeOf(
    new Parser().parse(`<http://a.org/x> <http://a.org/p> "1" ; <http://a.org/q> "2" .`),
  );
  const parts = (merge?: string) => [
    tablePart("a", "SELECT ?s ?p { ?s <http://a.org/p> ?p }", { 0: "p" }, "s"),
    tablePart("b", "SELECT ?t ?q { ?t <http://a.org/q> ?q }", { 1: "q" }, merge),
  ];
  const rowsOf = async (merge?: string) =>
    mergeRows(await select(combineTable(parts(merge)).series[0]!.text!, dataset));
  const [row, ...others] = await rowsOf("t");
  expect(others).toEqual([]);
  expect([row!.table_column_0, row!.table_column_1].map((cell) => cell![0]!.value)).toEqual([
    "1",
    "2",
  ]);
  // One by itself has nothing to be merged with.
  expect(await rowsOf()).toHaveLength(2);
  expect(combineTable(parts("gone")).problems.map(({ problem }) => problem)).toEqual([
    { problem: "chart-no-column", vars: { column: "gone" } },
  ]);
});

test("what a table merges on is saved, and a query that is taken out goes from it", () => {
  const store = RdfStore.createDefault();
  const table = DataFactory.blankNode("table");
  const one = DataFactory.namedNode("http://example.org/one");
  const other = DataFactory.namedNode("http://example.org/other");
  const bound = () => mergeOf(store, table)?.bindings.map(({ column }) => column);
  bindMerge(store, table, one, "a");
  bindMerge(store, table, other, "b");
  bindMerge(store, table, one, "c");
  expect(bound()?.sort()).toEqual(["b", "c"]);
  unbindQuery(store, table, one);
  expect(bound()).toEqual(["b"]);
  bindMerge(store, table, other, undefined);
  expect(store.size).toBe(0);
});

test("a query that is picked fills the columns of a table, and takes its own with it", () => {
  const store = RdfStore.createDefault();
  const table = DataFactory.blankNode("table");
  const one = DataFactory.namedNode("http://example.org/one");
  const other = DataFactory.namedNode("http://example.org/other");
  const column = (name: string) => ({ name, values: [text("A")], roles: [] });
  const bound = () =>
    columnsOfTable(store, table).map(({ bindings }) =>
      Object.fromEntries(
        bindings.map(({ query, column }) => [query.value.split("/").at(-1), column]),
      ),
    );
  fillColumns(store, table, one, ["name", "seats"].map(column));
  fillColumns(store, table, other, ["city", "name"].map(column));
  expect(bound()).toEqual([{ one: "name", other: "name" }, { one: "seats" }, { other: "city" }]);

  const [name, seats, city] = columnsOfTable(store, table).map(({ node }) => node);
  bindColumn(store, seats!, other, "city");
  bindColumn(store, name!, other, undefined);
  writeColumns(store, table, [seats!, name!]);
  expect(bound()).toEqual([{ one: "seats", other: "city" }, { one: "name" }]);
  expect(store.countQuads(city!, null, null, null)).toBe(0);
  unbindQuery(store, table, one);
  expect(bound()).toEqual([{ other: "city" }]);
  // Nothing of it is left behind.
  unbindQuery(store, table, other);
  expect(store.size).toBe(0);
});

test("a folder's page has its folders first, then what is drawn, then the queries", () => {
  const named = (name: string) =>
    DataFactory.namedNode(`${base}visualisations/kitchen-figures#${name}`);
  const names = (folder: string) =>
    contentsOf(queries, named(folder), ({ value }) => value.split("#")[1]!).map(
      ({ label }) => label,
    );
  expect(names("recipes")).toEqual([
    "nutrition",
    "recipes-gallery",
    "recipe-pictures",
    "recipes-per-cuisine",
  ]);
  expect(names("nutrition")).toEqual([
    "allergen-matrix",
    "allergens-table",
    "allergens-per-recipe",
    "energy-per-serving",
    "recipe-allergens",
  ]);
  expect(names("events")).toEqual([]);
});

const inMap = (name: string) => DataFactory.namedNode(`urn:manager:map:${name}`);

test("a map: a place for each row, in the colour of a node of the dataset", async () => {
  const run = runOver([
    "food/cuisines/cuisines",
    "food/cuisines/cuisine-shapes",
    "restaurants/chefs/chefs",
    "restaurants/chefs/chef-shapes",
    "model/vocabulary-shapes",
  ]);
  const [series] = seriesOf(
    queries,
    DataFactory.namedNode(`${base}visualisations/kitchen-figures#restaurants-map`),
  );
  const query = series!.query!;
  const full = queryWithPrefixes(queries, query, savedQuery(queries, query)!.text);
  const result = await run(full, ["en"]);
  // All but the description, which has no role by itself.
  const { descriptionColumn: _, iconColumn: __, typeColumn: ___, ...guessed } = series!.columns;
  expect(
    short(guessColumns(inputsFor("mapPlaces"), await queryColumns(full, result, run))),
  ).toEqual(guessed);
  const columns = mapColumns(result, series!.columns);
  if (isProblem(columns)) throw new Error(columns.problem);
  const colors = await readColors(result, columns.colorColumn!);
  const { places, things, unreadColors } = mapData(result, columns, textOf, colors);
  expect(result.rows.length).toBeGreaterThan(5);
  expect(places.getQuads(mapNode, inMap("place"))).toHaveLength(result.rows.length);
  expect(things).toHaveLength(result.rows.length);
  expect(unreadColors).toBe(0);
  const types = places.getQuads(null, inMap("type")).map(({ object }) => object.value);
  expect(types).toHaveLength(result.rows.length);
  expect(types.filter((type) => type.endsWith("european")).length).toBeGreaterThan(3);
  const [colour] = places.getQuads(null, inMap("color"));
  expect(places.getQuads(colour!.object as NamedNode, st("hue"))).toHaveLength(1);
  expect(places.getQuads(null, inMap("icon"))[0]!.object).toMatchObject({
    datatype: { value: "https://iconify.design" },
  });
});

test("a map says what it can't show", async () => {
  const wkt = (value: string) =>
    DataFactory.literal(
      value,
      DataFactory.namedNode("http://www.opengis.net/ont/geosparql#wktLiteral"),
    );
  const crs = "http://www.opengis.net/def/crs";
  const rows = [
    { g: wkt(`<${crs}/OGC/1.3/CRS84> POINT (5 52)`), l: text("A"), c: text("#ff0000") },
    { g: wkt(`<${crs}/EPSG/0/28992> POINT (155000 463000)`), l: text("B") },
    { g: wkt("POINT (6 52)"), l: text("C"), c: DataFactory.blankNode("colour") },
    { l: text("D") },
  ] as Record<string, Term>[];
  const result = found(["g", "l", "c"], rows);
  const columns = { geoColumn: "g", labelColumn: "l", colorColumn: "c" };
  expect(mapColumns(result, columns)).toEqual(columns);
  expect(mapColumns(result, { ...columns, geoColumn: "l" })).toEqual({ problem: "map-no-geo" });
  const data = mapData(result, columns, textOf, await readColors(result, "c"));
  expect(data).toMatchObject({ otherCoordinates: 1, unreadColors: 1 });
  expect(data.places.getQuads(null, inMap("geo")).map(({ object }) => object.value)).toEqual([
    "POINT (5 52)",
    "POINT (6 52)",
  ]);
});

test("a map reads a colour that a CONSTRUCT query makes", async () => {
  const quads = new Parser()
    .parse(`PREFIX st: <http://shapething.com/> PREFIX ex: <http://example.org/>
    ex:a ex:color [ st:hue 10 ; st:saturation 20 ; st:lightness 30 ] .`);
  const result = {
    ...constructTable(quads, []),
    describe: async () => RdfStore.createDefault(),
  };
  const colors = await readColors(result, "http://example.org/color");
  expect(colors.size).toBe(3);
});

test("each triple a CONSTRUCT query makes is there once, in every language", async () => {
  const { literal, namedNode } = DataFactory;
  const s = namedNode("http://example.org/a");
  const rows = [
    { s, o: literal("x", "en") },
    { s, o: literal("x", "nl") },
    { s, o: literal("x", "en") },
  ];
  const parts = await constructParts(
    "CONSTRUCT { ?s <http://example.org/p> ?o } WHERE { ?s ?p ?o }",
  );
  const { triples } = constructResult(parts!, rows, ["en"]);
  expect(triples!.map(({ object }) => (object as Literal).language)).toEqual(["en", "nl"]);
});
