import { Parser } from "n3";
import { expect, test } from "vitest";
import { sparqlSave } from "./sparqlDiff.ts";

const parse = (turtle: string) =>
  new Parser().parse(`
    @prefix ex: <http://example.org/> .
    @prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
    ${turtle}`);
const graph = "http://example.org/graph";

test("a changed triple term is a change", () => {
  const before = parse(`ex:a ex:p 1, 2 . ex:r rdf:reifies <<( ex:a ex:p 1 )>> .`);
  const after = parse(`ex:a ex:p 1, 2 . ex:r rdf:reifies <<( ex:a ex:p 2 )>> .`);
  const save = sparqlSave(graph, before, after);
  expect(save?.update).toContain("DELETE DATA");
  expect(save?.update).toContain("INSERT DATA");
  expect(save?.update).toContain("<<(");
});

test("a blank reifier has no subject above it, so the whole graph is written", () => {
  const before = parse(`ex:a ex:p 1 .`);
  const after = parse(`ex:a ex:p 1 {| ex:source "x" |} .`);
  const save = sparqlSave(graph, before, after);
  expect(save?.update).toContain("DROP SILENT GRAPH");
  expect(save?.update.match(/<<\(/g)).toHaveLength(1);
});

test("a blank node named in a triple term is not rewritten on its own", () => {
  const before = parse(`ex:a ex:p _:b . _:b ex:q 1 . ex:r rdf:reifies <<( _:b ex:q 1 )>> .`);
  const after = parse(`ex:a ex:p _:b . _:b ex:q 1, 2 . ex:r rdf:reifies <<( _:b ex:q 1 )>> .`);
  const save = sparqlSave(graph, before, after);
  expect(save?.update).toContain("DROP SILENT GRAPH");
  expect(save?.check).toMatch(/<<\(\s*\?b\d/);
});
