import { CompletionContext, type Completion } from "@codemirror/autocomplete";
import { EditorState, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { DataFactory } from "rdf-data-factory";
import { expect, test, vi } from "vitest";
import { completionSources, type CompletionOptions } from "./complete.ts";
import type { Suggest, SuggestRequest } from "./suggest.ts";

const factory = new DataFactory();
const ex = "http://example.org/";
const prefixes = { ex };

// The options at the | in a query, and what the text is once one is picked.
async function complete(query: string, options: Partial<CompletionOptions> = {}, explicit = true) {
  const pos = query.indexOf("|");
  const doc = query.slice(0, pos) + query.slice(pos + 1);
  const state = EditorState.create({ doc });
  const found: { option: Completion; from: number }[] = [];
  for (const source of completionSources({ prefixes, knownPrefixes: {}, ...options })) {
    const result = await source(new CompletionContext(state, pos, explicit));
    for (const option of result?.options ?? []) found.push({ option, from: result!.from });
  }
  return {
    labels: found.map(({ option }) => option.label),
    options: found.map(({ option }) => option),
    pick(label: string): string {
      const { option, from } = found.find(({ option }) => option.label === label)!;
      if (typeof option.apply !== "function") {
        return `${doc.slice(0, from)}${label}|${doc.slice(pos)}`;
      }
      let after = state;
      const view = {
        state,
        dispatch: (spec: TransactionSpec) => (after = state.update(spec).state),
      } as unknown as EditorView;
      option.apply(view, option, from, pos);
      const text = after.doc.toString();
      const { head } = after.selection.main;
      return `${text.slice(0, head)}|${text.slice(head)}`;
    },
  };
}

const suggests = (...terms: Awaited<ReturnType<Suggest>>) => vi.fn<Suggest>(async () => terms);
const asked = (suggest: ReturnType<typeof suggests>): SuggestRequest => suggest.mock.calls[0]![0];

test("a variable replaces what is typed of it, with its question mark", async () => {
  const { labels, pick } = await complete("SELECT ?name { ?s ex:p ?na| }");
  expect(labels).toEqual(["?name"]);
  expect(pick("?name")).toBe("SELECT ?name { ?s ex:p ?name| }");
});

test("keywords by where they fit", async () => {
  expect((await complete("SEL|")).labels).toEqual(["SELECT"]);
  expect((await complete("SELECT * { OPT| }")).labels).toEqual(["OPTIONAL"]);
  expect((await complete("SELECT * { ?s OPT| }")).labels).toEqual([]);
  expect((await complete("SELECT * { FILTER(STRS| }")).labels).toEqual(["STRSTARTS"]);
});

test("asks for what fits, and writes it with a prefix", async () => {
  const suggest = suggests({
    term: factory.namedNode(`${ex}tomato`),
    label: "Tomato",
    count: 12,
  });
  const { options, pick } = await complete("SELECT * { ?s a ex:Recipe ; ex:uses tom| }", {
    suggest,
  });
  expect(asked(suggest)).toMatchObject({
    position: "value",
    text: "tom",
    predicate: `${ex}uses`,
    about: { types: [`${ex}Recipe`] },
  });
  expect(options[0]).toMatchObject({ label: "ex:tomato", detail: "Tomato · 12×" });
  expect(pick("ex:tomato")).toBe("SELECT * { ?s a ex:Recipe ; ex:uses ex:tomato| }");
});

test("a prefixed name asks within its namespace", async () => {
  const suggest = suggests();
  await complete("SELECT * { ?s ex:na| }", { suggest });
  expect(asked(suggest)).toMatchObject({ position: "predicate", text: "na", namespace: ex });
});

test("a term adds the prefix it needs, after the others", async () => {
  const suggest = suggests({ term: factory.namedNode("http://food.example/basil") });
  const knownPrefixes = { food: "http://food.example/" };
  const first = await complete("SELECT * { ?s ex:uses | }", { suggest, knownPrefixes });
  expect(first.pick("food:basil")).toBe(
    "PREFIX food: <http://food.example/>\nSELECT * { ?s ex:uses food:basil| }",
  );
  const next = await complete("PREFIX a: <http://a/>\nSELECT * { ?s ex:uses bas| }", {
    suggest,
    knownPrefixes,
  });
  expect(next.pick("food:basil")).toBe(
    "PREFIX a: <http://a/>\nPREFIX food: <http://food.example/>\nSELECT * { ?s ex:uses food:basil| }",
  );
});

test("a prefix that means something else in the query is not used for it", async () => {
  const suggest = suggests({
    term: factory.namedNode("http://food.example/basil"),
    label: "Basil",
  });
  const { options } = await complete("PREFIX food: <http://other/> SELECT * { ?s ex:uses | }", {
    suggest,
    knownPrefixes: { food: "http://food.example/" },
  });
  expect(options.find(({ label }) => label === "<http://food.example/basil>")).toMatchObject({
    displayLabel: "Basil",
    detail: "http://food.example/basil",
  });
});

test("literals, over the closing quote", async () => {
  const xsd = (name: string) => factory.namedNode(`http://www.w3.org/2001/XMLSchema#${name}`);
  const suggest = suggests(
    { term: factory.literal('The "best"', "en") },
    { term: factory.literal("4", xsd("integer")) },
    { term: factory.literal("2026-01-01", xsd("date")) },
  );
  const { labels, pick } = await complete('SELECT * { ?s ex:p "The|" }', {
    suggest,
    knownPrefixes: { xsd: "http://www.w3.org/2001/XMLSchema#" },
  });
  expect(asked(suggest)).toMatchObject({ text: "The", literal: true });
  expect(labels).toEqual(['"The \\"best\\""@en', "4", '"2026-01-01"^^xsd:date']);
  expect(pick(labels[0]!)).toBe('SELECT * { ?s ex:p "The \\"best\\""@en| }');
});

test("opens by itself after a space where the data says what fits, not on a new line", async () => {
  const suggest = suggests({ term: factory.namedNode(`${ex}name`) });
  expect((await complete("SELECT * { ?s | }", { suggest }, false)).labels).toContain("ex:name");
  expect((await complete("SELECT * { ?s a ex:A ;\n  | }", { suggest }, false)).labels).toEqual([]);
  expect((await complete("SELECT * { | }", { suggest }, false)).labels).toEqual([]);
});

test("the rest completes when the host fails", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const suggest: Suggest = () => Promise.reject(new Error("offline"));
  expect((await complete("SELECT * { ?s ex:p | }", { suggest })).labels).toContain("?s");
  warn.mockRestore();
});

test("a keyword that is typed as one comes before the terms of the data", async () => {
  const suggest = suggests({ term: factory.namedNode(`${ex}author`) });
  expect((await complete("SELECT * { ?s a| }", { suggest })).labels).toEqual(["a", "ex:author"]);
  expect((await complete("SELECT * { OPT| }", { suggest })).labels[0]).toBe("OPTIONAL");
  expect((await complete("SELECT * { opt| }", { suggest })).labels[0]).toBe("ex:author");
});
