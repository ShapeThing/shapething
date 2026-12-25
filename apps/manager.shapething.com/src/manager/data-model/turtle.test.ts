import { Parser } from "n3";
import { expect, test } from "vitest";
import { describe, toTurtle } from "./turtle.ts";

const parse = (turtle: string) => new Parser().parse(turtle);
const prefixes = {
  ex: "http://example.org/",
  sh: "http://www.w3.org/ns/shacl#",
  xsd: "http://www.w3.org/2001/XMLSchema#",
  unused: "http://unused.example/",
};

const shape = parse(`
  @prefix ex: <http://example.org/> .
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  ex:PersonShape a sh:NodeShape ;
    sh:property [ sh:path ex:name ; sh:minCount 1 ] ;
    sh:property [ sh:path ex:knows ; sh:or ( [ sh:class ex:Person ] [ sh:class ex:Agent ] ) ] .
  ex:Other a sh:NodeShape .
`);

test("blank nodes and lists in place, only the prefixes in use", async () => {
  const turtle = toTurtle(shape, prefixes);
  expect(turtle).not.toContain("_:");
  expect(turtle).not.toContain("unused");
  expect(turtle).toContain("@prefix ex: <http://example.org/> .");
  expect(turtle).toMatch(/sh:or \(\s*\[/);
  // The same graph again.
  expect(parse(turtle)).toHaveLength(shape.length);
});

test("a blank node with two references keeps its label", async () => {
  const shared = parse(`
    @prefix ex: <http://example.org/> .
    ex:a ex:p _:x . ex:b ex:p _:x . _:x ex:q "v" .
  `);
  expect(toTurtle(shared, prefixes)).toMatch(/_:\w+/);
});

test("describe: the node and its blank nodes, not other nodes", () => {
  const person = shape.find((quad) => quad.subject.value === "http://example.org/PersonShape")!;
  const described = describe(shape, person.subject);
  expect(described.length).toBe(shape.length - 1);
  expect(described.some((quad) => quad.subject.value.endsWith("Other"))).toBe(false);
});

test("long value lists one per line, nested blocks indented", () => {
  const many = parse(`
    @prefix ex: <http://example.org/> .
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    ex:S sh:property ex:alpha, ex:beta, ex:gamma, ex:delta, ex:epsilon, ex:zeta, ex:eta ;
      sh:node [ sh:path ex:p ; sh:minCount 1 ; sh:datatype <http://www.w3.org/2001/XMLSchema#string> ] .
  `);
  expect(toTurtle(many, prefixes)).toBe(`@prefix ex: <http://example.org/> .
@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

ex:S
    sh:property
        ex:alpha,
        ex:beta,
        ex:gamma,
        ex:delta,
        ex:epsilon,
        ex:zeta,
        ex:eta ;
    sh:node [
        sh:path ex:p ;
        sh:minCount 1 ;
        sh:datatype xsd:string
    ] .
`);
});

test("what is said about a statement is written behind it, and described with its subject", () => {
  const quads = parse(`
    @prefix ex: <http://example.org/> .
    ex:a ex:p ex:b {| ex:source "one" ; ex:page 3 |}, ex:c {| ex:source "two" |} .
    ex:r ex:source "three" . ex:a ex:q "v"@en ~ ex:r .
    _:s ex:p 1 {| ex:source "four" |} .
  `);
  const turtle = toTurtle(quads, prefixes);
  expect(turtle.match(/\{\|/g)).toHaveLength(3);
  expect(turtle).toContain('<<( ex:a ex:q "v"@en )>>');
  expect(parse(turtle)).toHaveLength(quads.length);

  const described = describe(quads, quads[0].subject);
  expect(described.filter(({ predicate }) => predicate.value.endsWith("source"))).toHaveLength(3);
});
