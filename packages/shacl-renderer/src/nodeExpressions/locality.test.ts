import { expect, test } from "vite-plus/test";
import type { Term } from "@rdfjs/types";
import { ex, sh } from "@/helpers/namespaces.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { readsOnlyLocalData } from "@/nodeExpressions/locality.ts";
import { parseNodeExpression } from "@/nodeExpressions/parse.ts";

const prefixes = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shnex: <http://www.w3.org/ns/shacl-node-expr#> .
  @prefix sparql: <http://www.w3.org/ns/sparql#> .
  @prefix ex: <http://example.org/> .
`;

// Made-up example data: the loaded description of one baker, ex:mira - her own triples and her
// blank-node address. ex:tobi is only referenced, his description is not loaded.
const data = `
  ex:mira ex:name "Mira" ; ex:knows ex:tobi ;
    ex:address [ ex:city "Ollerby" ; ex:geo [ ex:lat 52 ] ] .
`;

async function isLocal(expression: string, focusNodes: Term[] = [ex("mira")]) {
  const store = await parseRdf(
    `${prefixes}\n${data}\nex:property sh:values ${expression} .`,
    "text/turtle",
  );
  const node = store.getQuads(ex("property"), sh("values"))[0].object;
  return readsOnlyLocalData(parseNodeExpression(node, store), focusNodes, store);
}

test("constants and the focus node read no data", async () => {
  expect(await isLocal(`"Hello"`)).toBe(true);
  expect(await isLocal(`[ shnex:var "focusNode" ]`)).toBe(true);
});

test("a path over the focus node's own triples is local", async () => {
  expect(await isLocal(`[ shnex:pathValues ex:name ]`)).toBe(true);
  expect(await isLocal(`[ shnex:count [ shnex:pathValues ex:knows ] ]`)).toBe(true);
  expect(await isLocal(`[ shnex:pathValues [ sh:alternativePath ( ex:name ex:knows ) ] ]`)).toBe(
    true,
  );
});

test("a predicate the focus node has no value for is still local: the description is complete", async () => {
  expect(await isLocal(`[ shnex:pathValues ex:age ]`)).toBe(true);
});

test("a path on through blank nodes is local", async () => {
  expect(await isLocal(`[ shnex:pathValues ( ex:address ex:city ) ]`)).toBe(true);
  expect(await isLocal(`[ shnex:pathValues ( ex:address ex:geo ex:lat ) ]`)).toBe(true);
});

test("a path on through another resource is not", async () => {
  expect(await isLocal(`[ shnex:pathValues ( ex:knows ex:name ) ]`)).toBe(false);
  expect(await isLocal(`[ shnex:pathValues [ sh:oneOrMorePath ex:knows ] ]`)).toBe(false);
});

test("a path that reaches no other resource is local, even a repeated one", async () => {
  expect(await isLocal(`[ shnex:pathValues [ sh:zeroOrMorePath ex:address ] ]`)).toBe(true);
});

test("incoming triples of the focus node are not", async () => {
  expect(await isLocal(`[ shnex:pathValues [ sh:inversePath ex:knows ] ]`)).toBe(false);
});

test("the whole dataset is not", async () => {
  expect(await isLocal(`[ shnex:instancesOf ex:Person ]`)).toBe(false);
});

test("a path from another node than the focus node is not", async () => {
  expect(await isLocal(`[ shnex:pathValues ex:name ; shnex:focusNode ex:tobi ]`)).toBe(false);
});

test("flatMap reads from the nodes it maps over", async () => {
  expect(
    await isLocal(
      `[ shnex:flatMap [ shnex:pathValues ex:city ] ; shnex:nodes [ shnex:pathValues ex:address ] ]`,
    ),
  ).toBe(true);
  expect(
    await isLocal(
      `[ shnex:flatMap [ shnex:pathValues ex:name ] ; shnex:nodes [ shnex:pathValues ex:knows ] ]`,
    ),
  ).toBe(false);
});

test("one non-local part makes the whole expression non-local", async () => {
  expect(
    await isLocal(
      `[ shnex:concat ( [ shnex:pathValues ex:name ] [ shnex:pathValues [ sh:inversePath ex:knows ] ] ) ]`,
    ),
  ).toBe(false);
});

test("a path from a function's output is not: its nodes can't be known up front", async () => {
  expect(
    await isLocal(
      `[ shnex:pathValues ex:name ; shnex:focusNode [ sparql:iri ( "http://example.org/mira" ) ] ]`,
    ),
  ).toBe(false);
});

test("every focus node counts as loaded", async () => {
  expect(await isLocal(`[ shnex:pathValues ( ex:knows ex:name ) ]`, [ex("mira"), ex("tobi")])).toBe(
    true,
  );
});
