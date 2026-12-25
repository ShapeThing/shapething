import { expect, test } from "vitest";
import { lintQuery } from "./lint.ts";

const marked = (query: string, prefixes = {}) =>
  lintQuery(query, prefixes).map(({ from, to, message }) => [query.slice(from, to), message]);

test("accepts SPARQL 1.2", () => {
  expect(marked("SELECT * { ?s ?p ?o {| ?a ?b |} . <<( ?s ?p ?o )>> ?c ?d }")).toEqual([]);
});

test("accepts a prefix the query has from elsewhere", () => {
  expect(marked("SELECT * { ?s ex:p ?o }", { ex: "http://example.org/" })).toEqual([]);
});

test("marks where it goes wrong", () => {
  expect(marked("SELECT * {\n ?s ?p }")).toEqual([["}", "Unexpected }"]]);
  expect(marked("SELECT * { ?s ?p ?o")).toEqual([["?o", "The query is not finished after this."]]);
  expect(marked("SELECT * { ?s ex:p ?o }")).toEqual([["ex:", "The prefix ex: is not declared."]]);
  expect(marked('SELECT * { ?s ?p "a }')).toEqual([['"a }', "This text has no closing quote."]]);
});
