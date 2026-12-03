import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import { factory } from "../data-model/rdf.ts";
import { parseData, validateData } from "./validateData.ts";

const model = factory.namedNode("http://example.org/model#");
const shapes = RdfStore.createDefault();
for (const quad of new Parser().parse(`
  @prefix ex: <http://example.org/> .
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  ex:PersonShape a sh:NodeShape ; sh:targetClass ex:Person ;
    sh:property [ sh:path ex:name ; sh:minCount 1 ] .
  ex:OffShape a sh:NodeShape ; sh:targetClass ex:Person ; sh:deactivated true ;
    sh:property [ sh:path ex:age ; sh:minCount 1 ] .
`)) {
  shapes.addQuad(factory.quad(quad.subject, quad.predicate, quad.object, model));
}

const sh = (local: string) => factory.namedNode(`http://www.w3.org/ns/shacl#${local}`);

test("a report of what does not conform, deactivated shapes left out", async () => {
  const data = parseData(`
    @prefix ex: <http://example.org/> .
    ex:alice a ex:Person ; ex:name "Alice" .
    ex:bob a ex:Person .
  `);
  const result = await validateData(shapes, data);
  expect(result.conforms).toBe(false);
  if (result.conforms) return;
  const results = result.report.getQuads(null, sh("result"));
  expect(results).toHaveLength(1);
  const focus = result.report.getQuads(results[0].object as never, sh("focusNode"));
  expect(focus[0].object.value).toBe("http://example.org/bob");
});

test("conforming data", async () => {
  const data = parseData(`<http://example.org/alice> a <http://example.org/Person> ;
    <http://example.org/name> "Alice" .`);
  expect((await validateData(shapes, data)).conforms).toBe(true);
});
