import { expect, test } from "vite-plus/test";
import type { NamedNode } from "@rdfjs/types";
import { parseRdf } from "@/helpers/rdf.ts";
import { factory } from "@/helpers/factory.ts";
import { ex, queryPrefixes } from "@/helpers/namespaces.ts";
import { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import {
  ontologyDescription,
  propertyLabel,
  termLabel,
  valueNodeClassifications,
  valueNodeColor,
  valueNodeIcon,
  valueNodeLabel,
} from "@/resolution/label.ts";
import type { BCP47 } from "@/types/BCP47.ts";
import { defaultWidgets } from "@/widgets/registry.ts";

const createShape = async ({
  shapes,
  data,
  scores,
  propertyShapes,
}: {
  shapes: string;
  data?: string;
  scores?: string;
  propertyShapes: NamedNode[];
}) => {
  const shapesGraph = await parseRdf(`${queryPrefixes}\n\n${shapes}`, "text/turtle");
  const dataGraph = await parseRdf(data ? `${queryPrefixes}\n\n${data}` : "", "text/turtle");
  const scoresGraph = scores
    ? await parseRdf(`${queryPrefixes}\n\n${scores}`, "text/turtle")
    : undefined;
  return new PropertyUIElement({
    widgetRegistry: defaultWidgets,
    shapesGraph,
    dataGraph,
    scoresGraph,
    focusNode: ex("Alice"),
    propertyShapes,
  });
};

test("propertyLabel step 1: the property shape's own sh:name, only when isPropertyPath is set", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:givenName ; sh:name "Given name" .
      ex:givenName rdfs:label "Should not be used" .
    `,
    propertyShapes: [ex("property1")],
  });

  expect(propertyLabel({ term: ex("givenName"), propertyShape: shape, isPropertyPath: true })).toBe(
    "Given name",
  );
});

test("propertyLabel step 1: an empty sh:name is a label too - it hides the header rather than falling through to the path's label", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:givenName ; sh:name "" .
      ex:givenName rdfs:label "Should not be used" .
    `,
    propertyShapes: [ex("property1")],
  });

  expect(propertyLabel({ term: ex("givenName"), propertyShape: shape, isPropertyPath: true })).toBe(
    "",
  );
});

test("propertyLabel does not leak the property shape's own sh:name when isPropertyPath is not set (e.g. labeling an unrelated term)", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:givenName ; sh:name "Given name" .
      ex:SomeWidget rdfs:label "Some Widget" .
    `,
    propertyShapes: [ex("property1")],
  });

  expect(propertyLabel({ term: ex("SomeWidget"), propertyShape: shape })).toBe("Some Widget");
});

test("propertyLabel step 2 (data graph) wins over step 3 (shapes graph) when both are present", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:givenName .
      ex:givenName rdfs:label "From shapes graph" .
    `,
    data: `ex:givenName rdfs:label "From data graph" .`,
    propertyShapes: [ex("property1")],
  });

  expect(propertyLabel({ term: ex("givenName"), propertyShape: shape, isPropertyPath: true })).toBe(
    "From data graph",
  );
});

test("propertyLabel step 3 (shapes graph) is used when the data graph has no matching triple", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:givenName .
      ex:givenName rdfs:label "From shapes graph" .
    `,
    propertyShapes: [ex("property1")],
  });

  expect(propertyLabel({ term: ex("givenName"), propertyShape: shape, isPropertyPath: true })).toBe(
    "From shapes graph",
  );
});

test("propertyLabel's scoresGraph extension is only reached after data and shapes graph both miss", async () => {
  const shape = await createShape({
    shapes: `ex:property1 a sh:PropertyShape ; sh:path ex:givenName .`,
    scores: `ex:givenName rdfs:label "From scores graph" .`,
    propertyShapes: [ex("property1")],
  });

  expect(propertyLabel({ term: ex("givenName"), propertyShape: shape, isPropertyPath: true })).toBe(
    "From scores graph",
  );
});

test("propertyLabel falls back to the local name when nothing matches at any step", async () => {
  const shape = await createShape({
    shapes: `ex:property1 a sh:PropertyShape ; sh:path ex:givenName .`,
    propertyShapes: [ex("property1")],
  });

  expect(propertyLabel({ term: ex("givenName"), propertyShape: shape, isPropertyPath: true })).toBe(
    "given Name",
  );
});

test("propertyLabel: a configured shui:labelPreference overrides step 1's sh:name check and steps 2-3's default rdfs:label, uniformly", async () => {
  const shape = await createShape({
    shapes: `
      ex:config a shui:Configuration ; shui:labelPreference ( skos:prefLabel ) .
      ex:property1 a sh:PropertyShape ; sh:path ex:givenName ; sh:name "Ignored - not configured" .
      ex:givenName skos:prefLabel "From configured predicate" ; rdfs:label "Ignored - not configured" .
    `,
    propertyShapes: [ex("property1")],
  });

  expect(propertyLabel({ term: ex("givenName"), propertyShape: shape, isPropertyPath: true })).toBe(
    "From configured predicate",
  );
});

test("propertyLabel: shui:languagePreference is honored when no explicit languages are passed", async () => {
  const shape = await createShape({
    shapes: `
      ex:config a shui:Configuration ; shui:languagePreference ( "nl" "en" ) .
      ex:property1 a sh:PropertyShape ; sh:path ex:givenName .
      ex:givenName rdfs:label "Given name"@en, "Voornaam"@nl .
    `,
    propertyShapes: [ex("property1")],
  });

  expect(propertyLabel({ term: ex("givenName"), propertyShape: shape, isPropertyPath: true })).toBe(
    "Voornaam",
  );
});

test("propertyLabel: sh:languageIn on the property shape does NOT override the caller's own language selection (chrome, not content)", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:givenName ; sh:languageIn ( "en" "nl" ) .
      ex:givenName rdfs:label "Given name"@en, "Voornaam"@nl .
    `,
    propertyShapes: [ex("property1")],
  });

  expect(
    propertyLabel({
      term: ex("givenName"),
      propertyShape: shape,
      languages: ["nl"],
      isPropertyPath: true,
    }),
  ).toBe("Voornaam");
});

test("valueNodeLabel step 1: a literal's own lexical form", async () => {
  const shape = await createShape({
    shapes: `ex:property1 a sh:PropertyShape .`,
    propertyShapes: [ex("property1")],
  });
  const literal = factory.literal("Alice", "en");

  expect(valueNodeLabel({ term: literal, propertyShape: shape })).toBe(literal);
});

test("valueNodeLabel step 2: a single shui:LabelRole path", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:node [
        sh:property [ sh:path ex:name ; shui:propertyRole shui:LabelRole ] ;
      ] .
    `,
    data: `ex:ingredient1 ex:name "Beef fillet"@en, "Runderhaas"@nl .`,
    propertyShapes: [ex("property1")],
  });

  expect(
    valueNodeLabel({ term: ex("ingredient1"), propertyShape: shape, languages: ["en"] }).value,
  ).toBe("Beef fillet");
});

test("valueNodeLabel step 2: a plain sh:alternativePath follows real SHACL semantics - the first branch with a value wins", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:node [
        sh:property [
          sh:path [ sh:alternativePath ( ex:value ex:unitCode ex:name ) ] ;
          shui:propertyRole shui:LabelRole ;
        ] ;
      ] .
      ex:KiloGM rdfs:label "Kilogram"@en, "Kilogram"@nl .
    `,
    data: `
      ex:ingredient1 ex:name "Beef fillet"@en, "Runderhaas"@nl ; ex:value 1.0 ; ex:unitCode ex:KiloGM .
    `,
    propertyShapes: [ex("property1")],
  });

  // No st:mergeAlternatives - only the first branch with a value (ex:value) contributes, matching
  // sh:alternativePath's real "OR" meaning rather than combining every branch.
  expect(
    valueNodeLabel({ term: ex("ingredient1"), propertyShape: shape, languages: ["en"] }).value,
  ).toBe("1.0");
});

test("valueNodeLabel step 2: st:mergeAlternatives combines an sh:alternativePath's branches into one label instead of picking the first", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:node [
        sh:property [
          sh:path [ sh:alternativePath ( ex:value ex:unitCode ex:name ) ] ;
          shui:propertyRole shui:LabelRole ;
          st:mergeAlternatives true ;
        ] ;
      ] .
      ex:KiloGM rdfs:label "Kilogram"@en, "Kilogram"@nl .
    `,
    data: `
      ex:ingredient1 ex:name "Beef fillet"@en, "Runderhaas"@nl ; ex:value 1.0 ; ex:unitCode ex:KiloGM .
    `,
    propertyShapes: [ex("property1")],
  });

  // Each branch resolves independently (the language-less ex:value literal, ex:unitCode recursed
  // to the unit's own rdfs:label, ex:name's best-language literal) and all three combine - the
  // language-less quantity no longer wins outright just because "en"/"nl" happen to be unmatched
  // for the whole pooled candidate set.
  expect(
    valueNodeLabel({ term: ex("ingredient1"), propertyShape: shape, languages: ["en"] }).value,
  ).toBe("1.0 Kilogram Beef fillet");
  expect(
    valueNodeLabel({ term: ex("ingredient1"), propertyShape: shape, languages: ["nl"] }).value,
  ).toBe("1.0 Kilogram Runderhaas");
});

test("valueNodeLabel step 2: st:mergeAlternatives skips a branch with no match, not left as a gap", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:node [
        sh:property [
          sh:path [ sh:alternativePath ( ex:value ex:unitCode ex:name ) ] ;
          shui:propertyRole shui:LabelRole ;
          st:mergeAlternatives true ;
        ] ;
      ] .
    `,
    data: `ex:ingredient1 ex:name "Beef fillet"@en ; ex:value 1.0 .`,
    propertyShapes: [ex("property1")],
  });

  expect(
    valueNodeLabel({ term: ex("ingredient1"), propertyShape: shape, languages: ["en"] }).value,
  ).toBe("1.0 Beef fillet");
});

test("valueNodeLabel step 3 (data graph, configured predicate, default rdfs:label)", async () => {
  const shape = await createShape({
    shapes: `ex:property1 a sh:PropertyShape .`,
    data: `ex:alice rdfs:label "Alice" .`,
    propertyShapes: [ex("property1")],
  });

  expect(valueNodeLabel({ term: ex("alice"), propertyShape: shape }).value).toBe("Alice");
});

test("valueNodeLabel step 4 (shapes graph, configured predicate) - previously entirely missing", async () => {
  const shape = await createShape({
    shapes: `ex:property1 a sh:PropertyShape . ex:alice rdfs:label "Alice from shapes" .`,
    propertyShapes: [ex("property1")],
  });

  expect(valueNodeLabel({ term: ex("alice"), propertyShape: shape }).value).toBe(
    "Alice from shapes",
  );
});

test("valueNodeLabel falls back to the IRI's local name resolution when nothing else matches", async () => {
  const shape = await createShape({
    shapes: `ex:property1 a sh:PropertyShape .`,
    propertyShapes: [ex("property1")],
  });

  expect(valueNodeLabel({ term: ex("someUnlabeledResource"), propertyShape: shape }).value).toBe(
    "some Unlabeled Resource",
  );
});

test("valueNodeLabel falls back to the blank node's own identifier when there is no label data", async () => {
  const shape = await createShape({
    shapes: `ex:property1 a sh:PropertyShape .`,
    propertyShapes: [ex("property1")],
  });
  const blankNode = factory.blankNode();

  expect(valueNodeLabel({ term: blankNode, propertyShape: shape }).value).toBe(blankNode.value);
});

test("valueNodeColor resolves a swatch color declared via st:ColorRole on a shape targeting the term's own rdf:type", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:favouriteColor .
      ex:SchemeShape a sh:NodeShape ; sh:targetClass ex:Scheme ;
        sh:property [ sh:path ex:swatch ; shui:propertyRole st:ColorRole ] .
    `,
    data: `ex:someScheme a ex:Scheme ; ex:swatch "#3b82f6" .`,
    propertyShapes: [ex("property1")],
  });

  expect(valueNodeColor({ term: ex("someScheme"), propertyShape: shape })).toBe("#3b82f6");
});

test("valueNodeColor converts an st:ColorEditor-style HSL blank node to hex", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:favouriteColor .
      ex:SchemeShape a sh:NodeShape ; sh:targetClass ex:Scheme ;
        sh:property [ sh:path ex:swatch ; shui:propertyRole st:ColorRole ] .
    `,
    data: `ex:someScheme a ex:Scheme ; ex:swatch [ st:hue 271 ; st:saturation 91 ; st:lightness 65 ] .`,
    propertyShapes: [ex("property1")],
  });

  expect(valueNodeColor({ term: ex("someScheme"), propertyShape: shape })).toBe("#a855f7");
});

test("valueNodeColor ignores an HSL blank node missing one of its three triples", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:favouriteColor .
      ex:SchemeShape a sh:NodeShape ; sh:targetClass ex:Scheme ;
        sh:property [ sh:path ex:swatch ; shui:propertyRole st:ColorRole ] .
    `,
    data: `ex:someScheme a ex:Scheme ; ex:swatch [ st:hue 271 ; st:saturation 91 ] .`,
    propertyShapes: [ex("property1")],
  });

  expect(valueNodeColor({ term: ex("someScheme"), propertyShape: shape })).toBeUndefined();
});

test("valueNodeColor is resolved off the value's own class, not propertyShape's sh:class/sh:node", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:favouriteConcept ; sh:class ex:Concept ;
        sh:node ex:ConceptShape .
      ex:ConceptShape sh:property [ sh:path ex:swatch ; shui:propertyRole st:ColorRole ] .
      ex:SchemeShape a sh:NodeShape ; sh:targetClass ex:Scheme ;
        sh:property [ sh:path ex:themeColor ; shui:propertyRole st:ColorRole ] .
    `,
    data: `
      ex:someConcept a ex:Concept ; ex:inScheme ex:someScheme .
      ex:someScheme a ex:Scheme ; ex:themeColor "#f59e0b" .
    `,
    propertyShapes: [ex("property1")],
  });

  // ex:someScheme has no ex:swatch of its own (that's ex:ConceptShape's path, which doesn't apply
  // to it) - only ex:SchemeShape's own ex:themeColor, found via its own rdf:type ex:Scheme.
  expect(valueNodeColor({ term: ex("someScheme"), propertyShape: shape })).toBe("#f59e0b");
});

test("valueNodeColor returns undefined for a literal (no rdf:type of its own to resolve a shape from)", async () => {
  const shape = await createShape({
    shapes: `ex:property1 a sh:PropertyShape ; sh:path ex:favouriteColor .`,
    propertyShapes: [ex("property1")],
  });

  expect(
    valueNodeColor({ term: factory.literal("Manufacturing"), propertyShape: shape }),
  ).toBeUndefined();
});

test("valueNodeColor returns undefined when the term's own class declares no st:ColorRole", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:favouriteColor .
      ex:SchemeShape a sh:NodeShape ; sh:targetClass ex:Scheme .
    `,
    data: `ex:someScheme a ex:Scheme .`,
    propertyShapes: [ex("property1")],
  });

  expect(valueNodeColor({ term: ex("someScheme"), propertyShape: shape })).toBeUndefined();
});

test("valueNodeLabel terminates on cyclic LabelRole data, falling back to the resource's own label steps", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:node [
        sh:property [ sh:path ex:sameAs ; shui:propertyRole shui:LabelRole ] ;
      ] .
    `,
    data: `
      ex:a ex:sameAs ex:b .
      ex:b ex:sameAs ex:a .
    `,
    propertyShapes: [ex("property1")],
  });

  // a -> b -> a: the second visit to ex:a skips the LabelRole step and resolves by local name.
  expect(valueNodeLabel({ term: ex("a"), propertyShape: shape }).value).toBe("a");
});

const iconShapes = `
  ex:islandsProperty a sh:PropertyShape ; sh:path ex:island ; sh:class ex:Island .
  ex:IslandShape a sh:NodeShape ;
    sh:targetClass ex:Island ;
    sh:property [
      sh:path ex:islandIcon ;
      sh:defaultValue <https://example.org/icons/island.svg> ;
      shui:propertyRole shui:IconRole ;
    ] .
`;

test("valueNodeIcon falls back to the IconRole property shape's sh:defaultValue", async () => {
  const shape = await createShape({
    shapes: iconShapes,
    data: `ex:texel a ex:Island .`,
    propertyShapes: [ex("islandsProperty")],
  });

  expect(valueNodeIcon({ term: ex("texel"), propertyShape: shape })?.value).toBe(
    "https://example.org/icons/island.svg",
  );
});

test("valueNodeIcon prefers the value's own IconRole value, as an IRI or xsd:anyURI literal", async () => {
  const shape = await createShape({
    shapes: iconShapes,
    data: `
      ex:krakatoa a ex:Island ; ex:islandIcon <https://example.org/icons/volcano.svg> .
      ex:surtsey a ex:Island ; ex:islandIcon "https://example.org/icons/new.svg"^^xsd:anyURI .
    `,
    propertyShapes: [ex("islandsProperty")],
  });

  expect(valueNodeIcon({ term: ex("krakatoa"), propertyShape: shape })?.value).toBe(
    "https://example.org/icons/volcano.svg",
  );
  const surtseyIcon = valueNodeIcon({ term: ex("surtsey"), propertyShape: shape });
  expect(surtseyIcon?.termType).toBe("NamedNode");
  expect(surtseyIcon?.value).toBe("https://example.org/icons/new.svg");
});

test("valueNodeIcon is undefined when no IconRole is declared", async () => {
  const shape = await createShape({
    shapes: `ex:islandsProperty a sh:PropertyShape ; sh:path ex:island ; sh:class ex:Island .`,
    data: `ex:texel a ex:Island .`,
    propertyShapes: [ex("islandsProperty")],
  });

  expect(valueNodeIcon({ term: ex("texel"), propertyShape: shape })).toBeUndefined();
});

test("termLabel: bare-term label resolution for a whole shapes graph in one store", async () => {
  const store = await parseRdf(
    `${queryPrefixes}

    ex:Config a shui:Configuration ; shui:languagePreference ( "nl" "en" ) .

    ex:name rdfs:label "name"@en, "naam"@nl .
    ex:Person rdfs:label "Person"@en, "Persoon"@nl .

    ex:PersonShape a sh:NodeShape ;
      sh:targetClass ex:Person ;
      sh:property ex:NameShape, ex:AgeShape, ex:BirthDateShape .
    ex:NameShape sh:path ex:name .
    ex:AgeShape sh:path ex:age ; sh:name "Age"@en .
    ex:BirthDateShape sh:path ex:birthDate .
    ex:Group a sh:PropertyGroup ; rdfs:label "Basics"@en, "Basis"@nl .
    `,
    "text/turtle",
  );
  const label = (term: NamedNode, languages?: ("en" | "nl")[]) =>
    termLabel({ term, shapesGraph: store, languages });

  // Node shape: no own label, so its target class's, in the preferred language.
  expect(label(ex("PersonShape"))).toBe("Persoon");
  expect(label(ex("PersonShape"), ["en"])).toBe("Person");
  // Property shape: its path's ontology label.
  expect(label(ex("NameShape"))).toBe("naam");
  // A wrong-language sh:name still beats the path's local name.
  expect(label(ex("AgeShape"))).toBe("Age");
  // Nothing at all: the path's humanized local name.
  expect(label(ex("BirthDateShape"))).toBe("birth Date");
  expect(label(ex("Group"))).toBe("Basis");
  expect(label(ex("Person"), ["en"])).toBe("Person");
});

test("ontologyDescription: the term's rdfs:comment, data graph first, then shapes, then scores", async () => {
  const shape = await createShape({
    shapes: `
      ex:property1 a sh:PropertyShape ; sh:path ex:widget .
      ex:InShapes rdfs:comment "From the shapes"@en .
    `,
    data: `ex:InShapes rdfs:comment "From the data"@en .`,
    scores: `ex:Widget rdfs:comment "Een widget"@nl, "A widget"@en .`,
    propertyShapes: [ex("property1")],
  });
  const describe = (term: NamedNode, languages: BCP47[] = ["en"]) =>
    ontologyDescription({ term, propertyShape: shape, languages });
  expect(describe(ex("InShapes"))).toBe("From the data");
  expect(describe(ex("Widget"))).toBe("A widget");
  expect(describe(ex("Widget"), ["nl"])).toBe("Een widget");
  expect(describe(ex("Nothing"))).toBeUndefined();
});

// A classification value can be of a wholly different class than the enclosing property's - a
// concept's skos:inScheme lands on a skos:ConceptScheme - so its label must come from the shape
// describing the value (the ClassificationRole property shape's sh:class or sh:node), not the
// concept shape's own LabelRole. The concept here is labelled ex:name, the scheme skos:prefLabel.
const classificationShape = (classification: string) => `
  ex:property1 a sh:PropertyShape ; sh:path ex:concept ; sh:class ex:Concept .
  ex:ConceptShape a sh:NodeShape ; sh:targetClass ex:Concept ;
    sh:property [ sh:path ex:name ; shui:propertyRole shui:LabelRole ] ,
      [ sh:path skos:inScheme ; shui:propertyRole shui:ClassificationRole ; ${classification} ] .
  ex:SchemeShape a sh:NodeShape ; sh:targetClass ex:Scheme ;
    sh:property [ sh:path skos:prefLabel ; shui:propertyRole shui:LabelRole ] .
`;

const classificationData = `
  ex:Alice ex:concept ex:ai .
  ex:ai a ex:Concept ; ex:name "AI"@en ; skos:inScheme ex:tech .
  ex:tech a ex:Scheme ; skos:prefLabel "Technology"@en .
`;

const classificationLabels = (shape: Awaited<ReturnType<typeof createShape>>): [string, string][] =>
  valueNodeClassifications({ term: ex("ai"), propertyShape: shape, languages: ["en"] }).map(
    ({ term, label }) => [term.value, label],
  );

test("valueNodeClassifications: a classification value is labelled by a shape targeting its own sh:class", async () => {
  const shape = await createShape({
    shapes: classificationShape("sh:class ex:Scheme"),
    data: classificationData,
    propertyShapes: [ex("property1")],
  });

  expect(classificationLabels(shape)).toEqual([["http://example.org/tech", "Technology"]]);
});

test("valueNodeClassifications: a classification value is labelled by its ClassificationRole property's sh:node", async () => {
  const shape = await createShape({
    shapes: classificationShape("sh:node ex:SchemeShape"),
    data: classificationData,
    propertyShapes: [ex("property1")],
  });

  expect(classificationLabels(shape)).toEqual([["http://example.org/tech", "Technology"]]);
});
