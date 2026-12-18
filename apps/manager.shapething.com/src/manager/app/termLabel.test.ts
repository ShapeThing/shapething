import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { expect, test } from "vitest";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory } from "../data-model/rdf.ts";
import { termLabel } from "./termLabel.ts";

const store = RdfStore.createDefault();
for (const quad of new Parser().parse(`
  @prefix ex: <http://example.org/>.
  @prefix owl: <http://www.w3.org/2002/07/owl#>.
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#>.
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#>.
  ex:Concept rdfs:label "Concept"@en .
  ex:Label rdfs:label "Label"@en .
  ex:status rdfs:label "status"@en .
  ex:union owl:sameAs [ owl:unionOf ( ex:Concept ex:Label ) ] .
  ex:nested owl:sameAs [ owl:intersectionOf ( ex:Concept [ owl:unionOf ( ex:Label ex:Concept ) ] ) ] .
  ex:not owl:sameAs [ owl:complementOf ex:Label ] .
  ex:some owl:sameAs [ a owl:Restriction ; owl:onProperty ex:status ; owl:someValuesFrom ex:Concept ] .
  ex:min owl:sameAs [ a owl:Restriction ; owl:onProperty ex:status ; owl:minQualifiedCardinality 1 ; owl:onClass ex:Label ] .
  ex:self owl:sameAs [ a owl:Restriction ; owl:onProperty ex:status ; owl:hasSelf true ] .
  ex:range owl:sameAs [ owl:onDatatype xsd:integer ; owl:withRestrictions ( [ xsd:minInclusive 0 ] [ xsd:maxInclusive 100 ] ) ] .
  ex:values owl:sameAs [ owl:oneOf ( "low" "high" ) ] .
  ex:plain owl:sameAs [ rdfs:comment "no class" ] .
`)) {
  store.addQuad(quad);
}

const dataModel = {
  store,
  prefixes: { xsd: "http://www.w3.org/2001/XMLSchema#" },
} as unknown as DataModel;
const sameAs = factory.namedNode("http://www.w3.org/2002/07/owl#sameAs");
const label = (local: string) => {
  const node = store.getQuads(factory.namedNode(`http://example.org/${local}`), sameAs)[0]!.object;
  return termLabel(node as never, dataModel, ["en"], undefined, "(blank node)");
};

test("an anonymous class reads as what it is made of", () => {
  expect(label("union")).toBe("Concept ∪ Label");
  expect(label("nested")).toBe("Concept ∩ (Label ∪ Concept)");
  expect(label("not")).toBe("¬Label");
  expect(label("some")).toBe("status some Concept");
  expect(label("min")).toBe("status min 1 Label");
  expect(label("self")).toBe("status Self");
  expect(label("range")).toBe("integer[≥ 0, ≤ 100]");
  expect(label("values")).toBe('{ "low", "high" }');
  expect(label("plain")).toBe("(blank node)");
});
