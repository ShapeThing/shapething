import { expect, test } from "vite-plus/test";
import { factory } from "@/helpers/factory.ts";
import { ex, sh } from "@/helpers/namespaces.ts";
import { sparqlEndpointFetch } from "@/facets/testing/sparqlEndpointShim.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { termKey } from "@/helpers/termKey.ts";
import { evaluateNodeExpression } from "@/nodeExpressions/evaluate.ts";
import { parseNodeExpression } from "@/nodeExpressions/parse.ts";
import { NotCompilableError } from "@/nodeExpressions/toSparql.ts";

const prefixes = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shnex: <http://www.w3.org/ns/shacl-node-expr#> .
  @prefix sparql: <http://www.w3.org/ns/sparql#> .
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix ex: <http://example.org/> .
`;

// Made-up example data: a small bakery with staff and orders.
const data = `
  ex:Baker rdfs:subClassOf ex:Person .
  ex:mira a ex:Baker ; ex:name "Mira" ; ex:age 34 ; ex:knows ex:tobi, ex:lune .
  ex:tobi a ex:Person ; ex:name "Tobi" ; ex:age 27 ; ex:knows ex:lune .
  ex:lune a ex:Person ; ex:name "Lune" ; ex:age 41 .
  ex:order1 ex:amount 3 ; ex:baker ex:mira .
  ex:order2 ex:amount 5 ; ex:baker ex:mira .
  ex:order3 ex:amount 2 ; ex:baker ex:tobi .
`;

/** Evaluates the sh:values of ex:property for each focus node, as lexical values. */
async function values(expression: string, focusNodes = [ex("mira")]) {
  const store = await parseRdf(
    `${prefixes}\n${data}\nex:property sh:values ${expression} .`,
    "text/turtle",
  );
  const node = store.getQuads(ex("property"), sh("values"))[0].object;
  const results = await evaluateNodeExpression(parseNodeExpression(node, store), focusNodes, {
    kind: "local",
    store,
  });
  return focusNodes.map((focusNode) => results.get(termKey(focusNode))!.map((term) => term.value));
}

test("constant", async () => {
  expect(await values(`"Hello"`)).toEqual([["Hello"]]);
});

test("focus node", async () => {
  expect(await values(`[ shnex:var "focusNode" ]`)).toEqual([["http://example.org/mira"]]);
});

test("path values", async () => {
  expect((await values(`[ shnex:pathValues ex:name ]`))[0]).toEqual(["Mira"]);
});

test("path values hold each node once, even through a sequence path", async () => {
  const [result] = await values(`[ shnex:pathValues ( ex:knows ex:knows ) ]`);
  expect(result).toEqual(["http://example.org/lune"]);
});

test("path values from another focus node", async () => {
  const [result] = await values(`[ shnex:pathValues ex:name ; shnex:focusNode ex:tobi ]`);
  expect(result).toEqual(["Tobi"]);
});

test("batches several focus nodes in one query", async () => {
  expect(await values(`[ shnex:pathValues ex:name ]`, [ex("mira"), ex("tobi")])).toEqual([
    ["Mira"],
    ["Tobi"],
  ]);
});

test("count, including an empty input", async () => {
  expect(
    await values(`[ shnex:count [ shnex:pathValues ex:knows ] ]`, [ex("mira"), ex("lune")]),
  ).toEqual([["2"], ["0"]]);
});

test("sum over an inverse path", async () => {
  const [result] = await values(
    `[ shnex:sum [ shnex:pathValues ( [ sh:inversePath ex:baker ] ex:amount ) ] ]`,
  );
  expect(result).toEqual(["8"]);
});

test("min and max, with no output for an empty input", async () => {
  expect(
    await values(`[ shnex:max [ shnex:pathValues ( ex:knows ex:age ) ] ]`, [
      ex("mira"),
      ex("lune"),
    ]),
  ).toEqual([["41"], []]);
});

test("exists", async () => {
  expect(
    await values(`[ shnex:exists [ shnex:pathValues ex:knows ] ]`, [ex("mira"), ex("lune")]),
  ).toEqual([["true"], ["false"]]);
});

test("if / then / else", async () => {
  const expression = `[
    shnex:if [ shnex:exists [ shnex:pathValues ex:knows ] ] ;
    shnex:then "social" ;
    shnex:else "quiet"
  ]`;
  expect(await values(expression, [ex("mira"), ex("lune")])).toEqual([["social"], ["quiet"]]);
});

test("concat keeps duplicates", async () => {
  const [result] = await values(`[ shnex:concat ( [ shnex:pathValues ex:name ] "Mira" ) ]`);
  expect(result).toEqual(["Mira", "Mira"]);
});

test("distinct", async () => {
  const [result] = await values(
    `[ shnex:distinct [ shnex:concat ( [ shnex:pathValues ex:name ] "Mira" ) ] ]`,
  );
  expect(result).toEqual(["Mira"]);
});

test("intersection", async () => {
  const [result] = await values(
    `[ shnex:intersection ( [ shnex:pathValues ex:knows ] [ shnex:pathValues ex:knows ; shnex:focusNode ex:tobi ] ) ]`,
  );
  expect(result).toEqual(["http://example.org/lune"]);
});

test("remove", async () => {
  const [result] = await values(
    `[ shnex:remove ex:tobi ; shnex:nodes [ shnex:pathValues ex:knows ] ]`,
  );
  expect(result).toEqual(["http://example.org/lune"]);
});

test("order by, descending", async () => {
  const [result] = await values(
    `[ shnex:orderBy [ shnex:pathValues ex:age ] ; shnex:desc true ; shnex:nodes [ shnex:instancesOf ex:Person ] ]`,
  );
  expect(result).toEqual(["lune", "mira", "tobi"].map((name) => `http://example.org/${name}`));
});

test("limit after order by, per focus node", async () => {
  const expression = `[
    shnex:limit 1 ;
    shnex:nodes [ shnex:orderBy [ shnex:pathValues ex:age ] ; shnex:nodes [ shnex:pathValues ex:knows ] ]
  ]`;
  expect(await values(expression, [ex("mira"), ex("tobi")])).toEqual([
    ["http://example.org/tobi"],
    ["http://example.org/lune"],
  ]);
});

test("instances of a class include instances of its subclasses", async () => {
  const [result] = await values(`[ shnex:instancesOf ex:Person ]`);
  expect(result.sort()).toEqual(
    ["lune", "mira", "tobi"].map((name) => `http://example.org/${name}`),
  );
});

test("flatMap runs an expression for each node", async () => {
  const [result] = await values(
    `[ shnex:flatMap [ shnex:pathValues ex:name ] ; shnex:nodes [ shnex:pathValues ex:knows ] ]`,
  );
  expect(result.sort()).toEqual(["Lune", "Tobi"]);
});

test("count inside flatMap counts per node", async () => {
  const [result] = await values(
    `[ shnex:sum [ shnex:flatMap [ shnex:count [ shnex:pathValues ex:knows ] ] ; shnex:nodes [ shnex:pathValues ex:knows ] ] ]`,
  );
  // tobi knows 1, lune knows 0.
  expect(result).toEqual(["1"]);
});

test("SPARQL functions", async () => {
  const [result] = await values(
    `[ sparql:concat ( [ shnex:pathValues ex:name ] " is " [ sparql:str [ sparql:plus ( [ shnex:pathValues ex:age ] 1 ) ] ] ) ]`,
  );
  expect(result).toEqual(["Mira is 35"]);
});

test("sparql:logical-not negates a boolean", async () => {
  expect(await values(`[ sparql:logical-not ( true ) ]`)).toEqual([["false"]]);
  expect(
    await values(`[ sparql:logical-not [ shnex:exists [ shnex:pathValues ex:nickname ] ] ]`),
  ).toEqual([["true"]]);
});

test("a function with an empty argument is not applied, coalesce is", async () => {
  expect(await values(`[ sparql:ucase [ shnex:pathValues ex:nickname ] ]`)).toEqual([[]]);
  expect(await values(`[ sparql:coalesce ( [ shnex:pathValues ex:nickname ] "none" ) ]`)).toEqual([
    ["none"],
  ]);
});

test("shape-based expressions are not compiled", async () => {
  await expect(
    values(`[ shnex:filterShape ex:SomeShape ; shnex:nodes [ shnex:pathValues ex:knows ] ]`),
  ).rejects.toThrow(NotCompilableError);
});

test("a blank node focus node in the local store", async () => {
  const store = await parseRdf(
    `${prefixes}\n[] ex:name "Unnamed bakery" ; ex:owner [ ex:name "Pim" ] .\nex:property sh:values [ shnex:pathValues ( ex:owner ex:name ) ] .`,
    "text/turtle",
  );
  const focusNode = store.getQuads(null, ex("owner"))[0].subject;
  const node = store.getQuads(ex("property"), sh("values"))[0].object;
  const results = await evaluateNodeExpression(parseNodeExpression(node, store), [focusNode], {
    kind: "local",
    store,
  });
  expect(results.get(termKey(focusNode))!.map((term) => term.value)).toEqual(["Pim"]);
});

test("an endpoint is asked about the IRI focus nodes only, in one query", async () => {
  const store = await parseRdf(
    `${prefixes}\n${data}\nex:property sh:values [ shnex:pathValues ex:name ] .`,
    "text/turtle",
  );
  const endpoint = sparqlEndpointFetch(store);
  const blank = factory.blankNode("someone");
  const node = store.getQuads(ex("property"), sh("values"))[0].object;
  const results = await evaluateNodeExpression(
    parseNodeExpression(node, store),
    [ex("mira"), ex("tobi"), blank],
    { kind: "endpoint", url: "https://data-endpoint.test/sparql" },
    { fetch: endpoint },
  );
  expect(results.get(termKey(ex("mira")))!.map((term) => term.value)).toEqual(["Mira"]);
  expect(results.get(termKey(ex("tobi")))!.map((term) => term.value)).toEqual(["Tobi"]);
  expect(results.get(termKey(blank))).toEqual([]);
  expect(endpoint.requests).toHaveLength(1);
});
