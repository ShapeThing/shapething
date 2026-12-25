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
import { hierarchiesOf, st } from "../hierarchy/roles.ts";
import { datasetPages } from "../owl/classLink.ts";
import { withLiteral } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { facetShapeOf } from "../hierarchy/facetShape.ts";
import { calendarColumns, calendarData, openingDay } from "./calendarData.ts";
import { barColumns, barsOf, scaleOf } from "./chartData.ts";
import { constructParts, constructTable, hasFrom, SUBJECT } from "./constructTable.ts";
import { canMove, isPartOf, moveToFolder } from "./folders.ts";
import { guessColumns, inputsOf } from "./inputs.ts";
import { queryColumns } from "./queryColumns.ts";
import { queryFormOf, savedQuery, withQueryText } from "./queryText.ts";
import type { RunQuery } from "./runQuery.ts";
import { isProblem, seriesOf, shownColumns } from "./series.ts";
import { visualisationView } from "./shapes.ts";
import { shownData } from "./shownData.ts";
import { firstColumns, orderedColumns, showColumns, tableColumns, tableData } from "./tableData.ts";
import { textsIn } from "./termText.ts";
import { timeLines, timeTicks, valueTicks } from "./timeSeriesData.ts";
import { queryFunctions, usesLabelFunction } from "./labelFunction.ts";
import { matrixColumns, matrixData } from "./matrixData.ts";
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

const textOf = textsIn(RdfStore.createDefault(), ["en"], "en");

test("a chart's series are its queries, with the columns they name", () => {
  const chart = DataFactory.namedNode(`${base}visualisations#cuisines-chart`);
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
  const [{ query, columns: chosen }] = seriesOf(
    queries,
    DataFactory.namedNode(`${base}visualisations#events-calendar`),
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
    "food/recipes",
    "food/recipe-shapes",
    "food/cuisines",
    "food/cuisine-shapes",
    "food/ingredient-catalogue",
    "food/allergens",
    "food/allergen-shapes",
    "restaurants/chefs",
    "restaurants/chef-shapes",
    "restaurants/events",
    "restaurants/event-model",
    "restaurants/guests",
    "restaurants/guest-model",
    "vocabulary-shapes",
  ]);
  for (const [name, shape] of [
    ["seats-chart", "barSeries"],
    ["cuisines-chart", "barSeries"],
    ["guests-chart", "timeLines"],
    ["guests-takeaway-chart", "timeLines"],
    ["allergen-matrix", "matrixCells"],
    ["events-calendar", "calendarEvents"],
  ] as const) {
    const chart = DataFactory.namedNode(`${base}visualisations#${name}`);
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
  const query = DataFactory.namedNode(`${base}visualisations#events`);
  const dataModel = {
    store: queries,
    dataModelIRI: DataFactory.namedNode(`${base}visualisations`),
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

test("every visualisation has a shape its page is shown through", () => {
  for (const name of [
    "seats-chart",
    "guests-chart",
    "allergen-matrix",
    "events-calendar",
    "allergens-table",
  ]) {
    const view = visualisationView(queries, DataFactory.namedNode(`${base}visualisations#${name}`));
    expect(view, name).toBeDefined();
    expect(shapesStore.getQuads(view!, sh("property")), name).toHaveLength(2);
  }
  const query = DataFactory.namedNode(`${base}visualisations#events`);
  expect(visualisationView(queries, query)).toBeUndefined();
});

test("values read as what they are called, and dates as the language writes them", () => {
  const dataset = storeOf([
    ...parse("public/example/food/recipes.ttl", "food/recipes"),
    ...parse("public/example/food/recipe-shapes.ttl", "food/recipe-shapes"),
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
  "food/recipes",
  "food/recipe-shapes",
  "food/ingredient-catalogue",
  "food/allergens",
  "food/allergen-shapes",
]);

test("a table: the chosen columns in their order, the rows in that of the query", async () => {
  const term = DataFactory.namedNode(`${base}visualisations#allergens-table`);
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

test("a table has a row for each subject of a CONSTRUCT query, and all of a SELECT query's", () => {
  const triples = new Parser().parse(`PREFIX ex: <http://example.org/>
    ex:a ex:p 1, 2 ; ex:q "x", "y" . ex:b ex:p 3 .`);
  const columns = {
    columns: ["p", "q"].map((name) => ({ column: `http://example.org/${name}` })),
  };
  const rowsOf = ({ rows }: { rows: RdfStore }) =>
    new Set(rows.getQuads().map(({ subject }) => subject.value)).size;
  const made = tableData(constructTable(triples, []), columns, textOf, (name) => name);
  expect(rowsOf(made)).toBe(2);
  // Its type, and two values in each of two cells.
  const subject = DataFactory.namedNode("urn:manager:table:row-000000000");
  expect(made.rows.getQuads(subject)).toHaveLength(5);
  const same = { variables: ["a"], rows: [{ a: text("A") }, { a: text("A") }] };
  expect(rowsOf(tableData(same, { columns: [{ column: "a" }] }, textOf, String))).toBe(2);
});

test("the columns of a table are written as a list, and keep their headings", () => {
  const store = RdfStore.createDefault();
  const series = DataFactory.blankNode("series");
  const names = () => shownColumns(store, series).map(({ column }) => column);
  showColumns(store, series, ["a", "http://example.org/p", "c"]);
  expect(names()).toEqual(["a", "http://example.org/p", "c"]);
  const [{ node }] = shownColumns(store, series) as [ReturnType<typeof shownColumns>[number]];
  store.addQuad(
    DataFactory.quad(
      node as NamedNode,
      DataFactory.namedNode("http://www.w3.org/2000/01/rdf-schema#label"),
      DataFactory.literal("First", "en"),
    ),
  );
  showColumns(store, series, ["c", "a"]);
  expect(names()).toEqual(["c", "a"]);
  expect(shownColumns(store, series)[1]!.labels.map(({ value }) => value)).toEqual(["First"]);
  // Nothing of it is left behind.
  showColumns(store, series, []);
  expect(store.size).toBe(0);
});

test("a column that is unchecked stays where it is in the form", () => {
  expect(orderedColumns([], ["c", "a"], ["a", "b", "c"])).toEqual(["c", "a", "b"]);
  expect(orderedColumns(["a", "b", "c"], ["a", "c"], ["a", "b", "c"])).toEqual(["a", "b", "c"]);
  // What is shown says its own order, as after an undo.
  expect(orderedColumns(["a", "b", "c"], ["c", "a"], ["a", "b", "c"])).toEqual(["c", "b", "a"]);
  // One the query no longer has, only while it is in the table.
  expect(orderedColumns(["gone", "a"], ["a"], ["a"])).toEqual(["a"]);
  expect(orderedColumns([], ["gone"], ["a"])).toEqual(["gone", "a"]);
});
