import { describe, expect, test } from "vitest";
import { analyse } from "./analyse.ts";

const ex = "http://example.org/";
const implied = { ex };

// The analysis at the | in a query.
const at = (query: string) => {
  const cursor = query.indexOf("|");
  return analyse(query.slice(0, cursor) + query.slice(cursor + 1), cursor, implied)!;
};
const position = (query: string) => at(query).position;
const nothing = { types: [], properties: [], objectOf: [] };

describe("the position of the cursor", () => {
  test.each([
    ["|", "clause"],
    ["SEL|", "clause"],
    ["SELECT ?x |", "clause"],
    ["SELECT * WHERE { |", "subject"],
    ["SELECT * WHERE { ?s |", "predicate"],
    ["SELECT * WHERE { ?s ex:p |", "value"],
    ["SELECT * WHERE { ?s ex:p ?o |", "pattern"],
    ["SELECT * WHERE { ?s ex:p ?o . |", "subject"],
    ["SELECT * WHERE { ?s ex:p ?o ; |", "predicate"],
    ["SELECT * WHERE { ?s ex:p ?o , |", "value"],
    ["SELECT * WHERE { ?s ex:p ex:|", "value"],
    ["SELECT * WHERE { ?s ex:|", "predicate"],
    ["SELECT * WHERE { ?s ex:p/|", "predicate"],
    ["SELECT * WHERE { ?s ^|", "predicate"],
    ["SELECT * WHERE { ?s (ex:p|ex:q)* |", "value"],
    ["SELECT * WHERE { ?s ex:p? |", "value"],
    ["SELECT * WHERE { ?s ex:p [ |", "predicate"],
    ["SELECT * WHERE { ?s ex:p [ ex:q ?o ] ; |", "predicate"],
    ["SELECT * WHERE { ?s ex:p ( |", "value"],
    ["SELECT * WHERE { ?s ex:p ?o {| |", "predicate"],
    ["SELECT * WHERE { ?s ex:p ?o {| ex:q ?r |} . |", "subject"],
    ["SELECT * WHERE { <<( |", "subject"],
    ["SELECT * WHERE { <<( ?s ?p ?o )>> |", "predicate"],
    ["SELECT * WHERE { << ?s ?p ?o >> ex:q |", "value"],
    ["SELECT * WHERE { GRAPH |", "graph"],
    ["SELECT * FROM |", "graph"],
    ["SELECT * FROM NAMED <http|", "graph"],
    ["SELECT * WHERE { GRAPH ?g { |", "subject"],
    ["SELECT * WHERE { OPTIONAL { ?s |", "predicate"],
    ["SELECT * WHERE { FILTER(|", "expression"],
    ["SELECT * WHERE { FILTER(?x > 3) |", "subject"],
    ["SELECT * WHERE { FILTER NOT EXISTS { ?s |", "predicate"],
    ["SELECT * WHERE { FILTER NOT EXISTS { ?s ex:p ?o } |", "subject"],
    ["SELECT * WHERE { BIND(|", "expression"],
    ["SELECT (COUNT(|", "expression"],
    ["SELECT (COUNT(?x) AS ?n) |", "clause"],
    ["SELECT * WHERE { { SELECT (COUNT(?x) AS ?n) WHERE { ?s |", "predicate"],
    ["SELECT * WHERE { ?s ex:p ?o } ORDER BY |", "clause"],
    ["CONSTRUCT { ?s |", "predicate"],
    ["DESCRIBE |", "subject"],
    ['SELECT * WHERE { ?s ex:p "a"^^|', "other"],
    ['SELECT * WHERE { ?s ex:p "a |', "value"],
  ])("%s", (query, kind) => {
    // The bars of paths and annotations are of the query: the last one is the cursor.
    const cursor = query.lastIndexOf("|");
    expect(analyse(query.slice(0, cursor), cursor, implied)?.position.kind).toBe(kind);
  });

  test("nothing in a comment", () => {
    expect(at("SELECT * WHERE { # what|")).toBeUndefined();
  });
});

describe("what the query says", () => {
  test("of the subject of a predicate, before and after it", () => {
    expect(
      position("SELECT * { ?m ex:chef ?s . ?s a ex:Chef ; ex:name ?n ; | . ?s ex:age ?age }"),
    ).toEqual({
      kind: "predicate",
      about: {
        types: [`${ex}Chef`],
        properties: [`${ex}name`, `${ex}age`],
        objectOf: [`${ex}chef`],
      },
    });
  });

  test("of the subject of a value, with the property", () => {
    expect(position("SELECT * { ?s a ex:Chef ; ex:knows ex:b| }")).toEqual({
      kind: "value",
      predicate: `${ex}knows`,
      about: { ...nothing, types: [`${ex}Chef`] },
    });
  });

  test("of a subject with a name", () => {
    expect(position("SELECT * { ex:anna | }")).toEqual({
      kind: "predicate",
      about: { ...nothing, iri: `${ex}anna` },
    });
  });

  test("a triple that is not finished does not take the next one with it", () => {
    expect(position("SELECT * { ?s ex:p |\n ?t a ex:Chef . ?s a ex:Recipe }")).toMatchObject({
      about: { types: [`${ex}Recipe`] },
    });
    expect(position("SELECT * { ?s |\n ?t a ex:Chef }")).toMatchObject({ about: nothing });
  });

  test("the next step of a path is of the values of the last one", () => {
    expect(position("SELECT * { ?s a ex:Chef ; ex:address/| }")).toEqual({
      kind: "predicate",
      about: { ...nothing, objectOf: [`${ex}address`] },
    });
    expect(position("SELECT * { ?s ex:address/ex:city | }")).toEqual({
      kind: "value",
      predicate: `${ex}city`,
      about: nothing,
    });
  });

  test("a blank node is a value of its property", () => {
    expect(position("SELECT * { ?s ex:address [ | ] }")).toMatchObject({
      about: { objectOf: [`${ex}address`] },
    });
  });

  test("of a variable that is compared or given values", () => {
    const value = { kind: "value", predicate: `${ex}city` };
    expect(position("SELECT * { ?s ex:city ?c FILTER(?c = |) }")).toMatchObject(value);
    expect(position("SELECT * { ?s ex:city ?c FILTER(?c IN (ex:a, |)) }")).toMatchObject(value);
    expect(position("SELECT * { VALUES ?c { ex:a | } ?s ex:city ?c }")).toMatchObject(value);
    expect(
      position("SELECT * { VALUES (?s ?c) { (ex:a ex:b) (ex:c |) } ?s ex:city ?c }"),
    ).toMatchObject(value);
    expect(position("SELECT * { ?s a ex:Chef FILTER(?s != |) }")).toMatchObject({
      kind: "subject",
      about: { types: [`${ex}Chef`] },
    });
  });
});

test("the graphs a pattern is about", () => {
  expect(at("SELECT * { GRAPH ex:g { ?s | } }").graphs).toEqual([`${ex}g`]);
  expect(at("SELECT * { GRAPH ex:g { OPTIONAL { ?s | } } }").graphs).toEqual([`${ex}g`]);
  expect(at("SELECT * { GRAPH ex:g { ?s ?p ?o } ?s | }").graphs).toBeUndefined();
  expect(at("SELECT * FROM ex:g FROM ex:h { ?s | }").graphs).toEqual([`${ex}g`, `${ex}h`]);
  expect(at("SELECT * { GRAPH ?g { ?s | } }").graphs).toBeUndefined();
});

test("the variables, but not the one that is typed", () => {
  expect(at("SELECT ?name { ?s ex:p ?na| . ?s ex:q ?r }").variables).toEqual(["?name", "?s", "?r"]);
});

test("the prefixes a query declares", () => {
  const { prefixes, prefixesEnd } = at("PREFIX a: <http://a/>\nSELECT * { | }");
  expect(prefixes).toEqual({ a: "http://a/" });
  expect(prefixesEnd).toBe(21);
});

test("a word as far as it is typed", () => {
  expect(at("SELECT * { ?s ex:na|me ?o }").word?.text).toBe("ex:na");
  expect(at("SELECT * { ?s ex:p <http://exa| }").word?.text).toBe("<http://exa");
  expect(at('SELECT * { ?s ex:p "Ann|" }').word?.text).toBe('"Ann');
  expect(at('SELECT * { ?s ex:p "Anna"| }').word).toBeUndefined();
});
