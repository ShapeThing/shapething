import { expect, test } from "vitest";
import { resultVariables, selectClause } from "./selectClause.ts";

test("the selected variables in order, an expression by the name it is given", () => {
  expect(
    selectClause(`PREFIX select: <http://example.org/#from>
      # SELECT ?not FROM
      SELECT DISTINCT ?b (COUNT(DISTINCT ?x) AS ?count) $a (IF(EXISTS { ?s ?p "FROM" }, 1, 2) AS ?has)
      WHERE { ?b ?c ?d }`),
  ).toEqual({ variables: ["b", "count", "a", "has"], from: false });
});

test("FROM only counts as the query's dataset", () => {
  expect(selectClause("SELECT ?s FROM <http://example.org/g> { ?s ?p ?o }").from).toBe(true);
  expect(selectClause("select * from named <http://example.org/g> where {}").from).toBe(true);
  expect(selectClause("SELECT ?from WHERE { ?from ex:from ex:x }").from).toBe(false);
});

test("SELECT * has the variables of its rows, in the order the query names them", () => {
  const rows = [{ o: 1 }, { s: 1, o: 1 }];
  expect(resultVariables("SELECT * { ?s ?p ?o }", rows)).toEqual(["s", "o"]);
  expect(resultVariables("SELECT ?o ?s { ?s ?p ?o }", [])).toEqual(["o", "s"]);
});
