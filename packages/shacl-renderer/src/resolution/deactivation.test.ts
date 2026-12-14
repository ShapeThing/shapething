import { expect, test } from "vite-plus/test";
import { parseRdf } from "@/helpers/rdf.ts";
import { ex, queryPrefixes, schema } from "@/helpers/namespaces.ts";
import {
  conditionallyDeactivatedShapes,
  deactivatedShapesForFocusNode,
  readDeactivationDependencies,
} from "@/resolution/deactivation.ts";
import { orphanedTargetWhereObjects } from "@/resolution/targets.ts";
import { childrenForShape } from "@/structure/childrenForShape.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { termKey } from "@/helpers/termKey.ts";
import { sh } from "@/helpers/namespaces.ts";
import { defaultWidgets } from "@/widgets/registry.ts";

const prefixes = `${queryPrefixes}
prefix shnex: <http://www.w3.org/ns/shacl-node-expr#>
prefix sparql: <http://www.w3.org/ns/sparql#>`;

async function graphs({ shapes, data }: { shapes: string; data?: string }) {
  return {
    shapesGraph: await parseRdf(`${prefixes}\n\n${shapes}`, "text/turtle"),
    dataGraph: await parseRdf(data ? `${prefixes}\n\n${data}` : "", "text/turtle"),
  };
}

// The locale-dependent name order: family name first for the listed languages.
const nameOrderShapes = `
  ex:PersonShape a sh:NodeShape ;
    sh:node ex:FamilyNameFirstShape , ex:GivenNameFirstShape ;
    sh:property [ sh:path schema:givenName ] , [ sh:path schema:familyName ] .

  ex:FamilyNameFirstShape a sh:NodeShape ;
    sh:deactivated [ sparql:logical-not ( [ st:prefersLanguageIn ( "ja" "zh" "ko" "vi" "hu" "km" ) ] ) ] ;
    sh:property [ sh:path schema:familyName ; sh:order 1 ] , [ sh:path schema:givenName ; sh:order 2 ] .

  ex:GivenNameFirstShape a sh:NodeShape ;
    sh:deactivated [ st:prefersLanguageIn ( "ja" "zh" "ko" "vi" "hu" "km" ) ] ;
    sh:property [ sh:path schema:givenName ; sh:order 1 ] , [ sh:path schema:familyName ; sh:order 2 ] .
`;

test("conditionallyDeactivatedShapes: only expression-valued sh:deactivated", async () => {
  const { shapesGraph } = await graphs({
    shapes: `${nameOrderShapes}\nex:OffShape a sh:NodeShape ; sh:deactivated true .`,
  });
  expect(conditionallyDeactivatedShapes(shapesGraph).map(({ shape }) => shape.value)).toEqual([
    ex("FamilyNameFirstShape").value,
    ex("GivenNameFirstShape").value,
  ]);
});

test("st:prefersLanguageIn follows the interface language, by language range", async () => {
  const { shapesGraph, dataGraph } = await graphs({ shapes: nameOrderShapes });
  const deactivated = async (interfaceLanguage?: string) =>
    (
      await deactivatedShapesForFocusNode(ex("haruka"), shapesGraph, dataGraph, {
        interfaceLanguage,
      })
    ).map((shape) => shape.value);

  expect(await deactivated("ja")).toEqual([ex("GivenNameFirstShape").value]);
  expect(await deactivated("ja-JP")).toEqual([ex("GivenNameFirstShape").value]);
  expect(await deactivated("en")).toEqual([ex("FamilyNameFirstShape").value]);
  // No interface language known: the function is false.
  expect(await deactivated(undefined)).toEqual([ex("FamilyNameFirstShape").value]);
});

test("st:editsLanguageIn follows the content language", async () => {
  const { shapesGraph, dataGraph } = await graphs({
    shapes: `ex:KanaShape a sh:NodeShape ; sh:deactivated [ sparql:logical-not ( [ st:editsLanguageIn ( "ja" ) ] ) ] .`,
  });
  const deactivated = async (contentLanguage: string) =>
    (
      await deactivatedShapesForFocusNode(ex("haruka"), shapesGraph, dataGraph, {
        interfaceLanguage: "ja",
        contentLanguage,
      })
    ).map((shape) => shape.value);

  expect(await deactivated("ja")).toEqual([]);
  expect(await deactivated("nl")).toEqual([ex("KanaShape").value]);
});

test("a data-dependent expression follows the focus node's data", async () => {
  const shapes = `
    ex:PersonDetailsShape a sh:NodeShape ;
      sh:deactivated [ shnex:exists [ shnex:pathValues ex:isOrganization ] ] ;
      sh:property [ sh:path schema:birthDate ] .
  `;
  const person = await graphs({ shapes, data: `ex:wren schema:name "Wren Halloway" .` });
  expect(
    await deactivatedShapesForFocusNode(ex("wren"), person.shapesGraph, person.dataGraph, {}),
  ).toEqual([]);

  const organization = await graphs({
    shapes,
    data: `ex:mossgate schema:name "Mossgate Ceramics" ; ex:isOrganization true .`,
  });
  expect(
    (
      await deactivatedShapesForFocusNode(
        ex("mossgate"),
        organization.shapesGraph,
        organization.dataGraph,
        {},
      )
    ).map((shape) => shape.value),
  ).toEqual([ex("PersonDetailsShape").value]);
});

test("readDeactivationDependencies reads the paths an expression walks", async () => {
  const { shapesGraph, dataGraph } = await graphs({
    shapes: `ex:S a sh:NodeShape ; sh:deactivated [ shnex:exists [ shnex:pathValues ex:isOrganization ] ] .`,
  });
  const reads: string[] = [];
  const tracked = {
    getQuads: (...args: Parameters<typeof dataGraph.getQuads>) => {
      reads.push(args[1]?.value ?? "*");
      return dataGraph.getQuads(...args);
    },
  } as typeof dataGraph;
  expect(
    readDeactivationDependencies(conditionallyDeactivatedShapes(shapesGraph), ex("x"), tracked),
  ).toBe(true);
  expect(reads).toEqual([ex("isOrganization").value]);
});

test("childrenForShape: a deactivated set drops the shape, and sh:order follows the active one", async () => {
  const { shapesGraph, dataGraph } = await graphs({ shapes: nameOrderShapes });
  const orderOf = (deactivated: string[]) => {
    const elements = childrenForShape(
      shapesGraph,
      dataGraph,
      ex("PersonShape"),
      ex("haruka"),
      undefined,
      defaultWidgets,
      [],
      new Set(deactivated),
    ) as PropertyUIElement[];
    return Object.fromEntries(
      elements.map((element) => {
        const path = element.propertyPath();
        if (path?.type !== "predicate") throw new Error("Expected a predicate path");
        return [path.predicate.value, element.get(sh("order"))];
      }),
    );
  };

  expect(orderOf([termKey(ex("GivenNameFirstShape"))])).toEqual({
    [schema("givenName").value]: 2,
    [schema("familyName").value]: 1,
  });
  expect(orderOf([termKey(ex("FamilyNameFirstShape"))])).toEqual({
    [schema("givenName").value]: 1,
    [schema("familyName").value]: 2,
  });
});

test("orphanedTargetWhereObjects: values only a deactivated shape declared are reported", async () => {
  const { shapesGraph, dataGraph } = await graphs({
    shapes: `
      ex:PartyShape a sh:NodeShape ; sh:node ex:PersonDetailsShape ; sh:property [ sh:path schema:name ] .
      ex:PersonDetailsShape a sh:NodeShape ;
        sh:deactivated [ shnex:exists [ shnex:pathValues ex:isOrganization ] ] ;
        sh:property [ sh:path schema:birthDate ] , [ sh:path schema:name ] .
    `,
    data: `ex:mossgate schema:name "Mossgate Ceramics" ; schema:birthDate "1990-04-02" ; ex:isOrganization true .`,
  });

  const orphaned = await orphanedTargetWhereObjects(
    ex("mossgate"),
    shapesGraph,
    dataGraph,
    [ex("PartyShape")],
    undefined,
    [ex("PersonDetailsShape")],
  );
  // schema:name is still declared by the active PartyShape, so only the birth date goes.
  expect(orphaned.map((entry) => (entry.kind === "value" ? entry.value.value : ""))).toEqual([
    "1990-04-02",
  ]);
});

test("validation evaluates an expression-valued sh:deactivated with the same languages", async () => {
  const { Engine } = await import("shacl-engine");
  const { factory } = await import("@/helpers/factory.ts");
  const { shaclEngineContextFunctions } = await import("@/validation/contextFunctions.ts");
  // ex:FamilyNameFirstShape requires a middle name, so it only fails validation while active.
  const { shapesGraph, dataGraph } = await graphs({
    shapes: `${nameOrderShapes}\nex:FamilyNameFirstShape sh:property [ sh:path ex:middleName ; sh:minCount 1 ] .`,
    data: `ex:haruka a schema:Person ; schema:givenName "Haruka" ; schema:familyName "Tanabe" .`,
  });
  const conforms = async (interfaceLanguage: string) => {
    const engine = new Engine(shapesGraph.asDataset(), {
      factory,
      functions: shaclEngineContextFunctions({ interfaceLanguage }),
    });
    const report = await engine.validate(
      { dataset: dataGraph.asDataset(), terms: [ex("haruka")] },
      [{ terms: [ex("PersonShape")] }],
    );
    return report.conforms;
  };
  expect(await conforms("en")).toBe(true);
  expect(await conforms("ja")).toBe(false);
});
