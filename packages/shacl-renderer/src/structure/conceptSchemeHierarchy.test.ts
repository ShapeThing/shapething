import { expect, test } from "vite-plus/test";
import type { NamedNode } from "@rdfjs/types";
import { parseRdf } from "@/helpers/rdf.ts";
import { ex, queryPrefixes } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import {
  buildConceptSchemeForest,
  layoutSchemeSelection,
  rollUpSchemeCounts,
  schemeAncestors,
  schemeNarrowerEdges,
} from "@/structure/conceptSchemeHierarchy.ts";
import { defaultWidgets } from "@/widgets/registry.ts";

// A property whose values are concept schemes, plus the schemes and the concept-level mapping that
// relates two of them. The schemes are never linked directly - only through their concepts.
const makeProperty = async () => {
  const shapesGraph = await parseRdf(
    `${queryPrefixes}

     ex:property1 sh:path ex:scheme .`,
    "text/turtle",
  );
  const dataGraph = await parseRdf(
    `${queryPrefixes}

     ex:techScheme a skos:ConceptScheme ; rdfs:label "Tech" .
     ex:dataScheme a skos:ConceptScheme ; rdfs:label "Data" .
     ex:businessScheme a skos:ConceptScheme ; rdfs:label "Business" .
     ex:techAI skos:inScheme ex:techScheme ; skos:narrowMatch ex:dsML .
     ex:dsML skos:inScheme ex:dataScheme ; skos:broadMatch ex:techAI .`,
    "text/turtle",
  );
  return new PropertyUIElement({
    widgetRegistry: defaultWidgets,
    shapesGraph,
    dataGraph,
    focusNode: ex("unused"),
    propertyShapes: [ex("property1")],
  });
};

test("schemeNarrowerEdges - projects a concept-level skos:broadMatch/narrowMatch into a scheme-level broader -> narrower edge", async () => {
  const property = await makeProperty();
  const edges = schemeNarrowerEdges([property.dataGraph]);
  expect(edges).toEqual([{ broader: ex("techScheme"), narrower: ex("dataScheme") }]);
});

test("schemeNarrowerEdges - does not relate two schemes whose concepts have no mapping", async () => {
  const property = await makeProperty();
  const edges = schemeNarrowerEdges([property.dataGraph]);
  expect(edges.some((edge) => edge.narrower.equals(ex("businessScheme")))).toBe(false);
});

test("buildConceptSchemeForest - nests the narrower scheme under the broader, and keeps an unmapped scheme as its own root", async () => {
  const property = await makeProperty();
  const forest = buildConceptSchemeForest(
    property,
    [ex("techScheme"), ex("dataScheme"), ex("businessScheme")] as NamedNode[],
    ["en"],
  );

  expect(forest.map((node) => node.term.value)).toEqual([
    ex("techScheme").value,
    ex("businessScheme").value,
  ]);
  expect(forest[0].label).toBe("Tech");
  expect(forest[0].children.map((child) => child.term.value)).toEqual([ex("dataScheme").value]);
  expect(forest[1].children).toEqual([]);
});

test("layoutSchemeSelection - an ancestor and its descendant read as one broad-to-narrow trail", async () => {
  const property = await makeProperty();
  const forest = buildConceptSchemeForest(
    property,
    [ex("techScheme"), ex("dataScheme")] as NamedNode[],
    ["en"],
  );
  const layout = layoutSchemeSelection(
    [ex("dataScheme"), ex("techScheme")] as NamedNode[],
    schemeAncestors(forest),
  );
  expect(layout).toEqual({
    trail: true,
    ordered: [ex("techScheme"), ex("dataScheme")],
  });
});

test("layoutSchemeSelection - two unrelated schemes stay a comma-set in the caller's own order", async () => {
  const property = await makeProperty();
  const forest = buildConceptSchemeForest(
    property,
    [ex("techScheme"), ex("dataScheme"), ex("businessScheme")] as NamedNode[],
    ["en"],
  );
  const layout = layoutSchemeSelection(
    [ex("dataScheme"), ex("businessScheme")] as NamedNode[],
    schemeAncestors(forest),
  );
  expect(layout).toEqual({
    trail: false,
    ordered: [ex("dataScheme"), ex("businessScheme")],
  });
});

test("rollUpSchemeCounts - a broader scheme's count includes every narrower scheme under it", async () => {
  const property = await makeProperty();
  const forest = buildConceptSchemeForest(
    property,
    [ex("techScheme"), ex("dataScheme")] as NamedNode[],
    ["en"],
  );
  const rolledUp = rollUpSchemeCounts(
    forest,
    new Map([
      [termKey(ex("techScheme")), 1],
      [termKey(ex("dataScheme")), 2],
    ]),
  );
  expect(rolledUp.get(termKey(ex("techScheme")))).toBe(3);
  expect(rolledUp.get(termKey(ex("dataScheme")))).toBe(2);
});
