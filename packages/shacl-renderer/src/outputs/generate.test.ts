import { expect, test } from "vite-plus/test";
import { parseRdf } from "@/helpers/rdf.ts";
import { ex, rdf } from "@/helpers/namespaces.ts";
import { generate } from "@/outputs/generate.ts";

test("generate - fakes values via faker:generator annotations, respecting sh:minCount/sh:maxCount", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        @prefix faker: <https://fakerjs.dev/> .

        ex:Person a sh:NodeShape ;
            sh:property [ sh:path ex:givenName ; sh:datatype xsd:string ; faker:generator faker:person.firstName ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:property [ sh:path ex:familyName ; sh:datatype xsd:string ; faker:generator faker:person.lastName ; sh:minCount 1 ; sh:maxCount 1 ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("person1"),
    nodeShapes: [ex("Person")],
    seed: 1,
  });

  const [givenName] = dataGraph.getQuads(ex("person1"), ex("givenName"));
  const [familyName] = dataGraph.getQuads(ex("person1"), ex("familyName"));
  expect(givenName.object.value).toEqual(expect.any(String));
  expect(givenName.object.value.length).toBeGreaterThan(0);
  expect(familyName.object.value.length).toBeGreaterThan(0);
});

test("generate - picks from st:suggestedValues when the property has no faker:generator, so values repeat", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        @prefix st: <http://shapething.com/> .

        ex:Person a sh:NodeShape ;
            sh:property [
                sh:path ex:tag ;
                sh:datatype xsd:string ;
                sh:minCount 3 ;
                st:suggestedValues ( "family" "work" ) ;
            ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("person1"),
    nodeShapes: [ex("Person")],
    seed: 1,
  });

  const tags = dataGraph.getQuads(ex("person1"), ex("tag")).map((quad) => quad.object.value);
  expect(tags.length).toBeGreaterThan(0);
  for (const tag of tags) expect(["family", "work"]).toContain(tag);
});

test("generate - composes a faker:generator rdf:List of calls and literal separators into one string", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        @prefix faker: <https://fakerjs.dev/> .

        ex:Recipe a sh:NodeShape ;
            sh:property [
                sh:path ex:address ;
                sh:datatype xsd:string ;
                sh:maxCount 1 ;
                sh:minCount 1 ;
                faker:generator ( faker:location.city ", " faker:location.country ) ;
            ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("recipe1"),
    nodeShapes: [ex("Recipe")],
    seed: 1,
  });

  const [address] = dataGraph.getQuads(ex("recipe1"), ex("address"));
  expect(address.object.value).toMatch(/^.+, .+$/);
});

test("generate - fakes sensible values from sh:datatype and a property-name keyword guess, with no faker:generator anywhere in the shape", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

        ex:Person a sh:NodeShape ;
            sh:property [ sh:path ex:email ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:property [ sh:path ex:active ; sh:datatype xsd:boolean ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:property [ sh:path ex:birthDate ; sh:datatype xsd:date ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:property [
                sh:path ex:score ;
                sh:datatype xsd:integer ;
                sh:minInclusive 0 ;
                sh:maxInclusive 100 ;
                sh:minCount 1 ;
                sh:maxCount 1 ;
            ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("person1"),
    nodeShapes: [ex("Person")],
    seed: 1,
  });

  const [email] = dataGraph.getQuads(ex("person1"), ex("email"));
  const [active] = dataGraph.getQuads(ex("person1"), ex("active"));
  const [birthDate] = dataGraph.getQuads(ex("person1"), ex("birthDate"));
  const [score] = dataGraph.getQuads(ex("person1"), ex("score"));

  expect(email.object.value).toContain("@");
  expect(["true", "false"]).toContain(active.object.value);
  expect(birthDate.object.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(Number(score.object.value)).toBeGreaterThanOrEqual(0);
  expect(Number(score.object.value)).toBeLessThanOrEqual(100);
});

test("generate - picks a random value from sh:in", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .

        ex:Person a sh:NodeShape ;
            sh:property [ sh:path ex:gender ; sh:in ( "Male" "Female" ) ; sh:minCount 1 ; sh:maxCount 1 ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("person1"),
    nodeShapes: [ex("Person")],
    seed: 1,
  });

  const [gender] = dataGraph.getQuads(ex("person1"), ex("gender"));
  expect(["Male", "Female"]).toContain(gender.object.value);
});

test("generate - picks an IRI from sh:in as that IRI, not as a string", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .

        ex:Book a sh:NodeShape ;
            sh:property [ sh:path ex:genre ; sh:in ( ex:novel ex:poetry ) ; sh:minCount 1 ; sh:maxCount 1 ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("book1"),
    nodeShapes: [ex("Book")],
    seed: 1,
  });

  const [genre] = dataGraph.getQuads(ex("book1"), ex("genre"));
  expect(genre.object.termType).toEqual("NamedNode");
  expect([ex("novel").value, ex("poetry").value]).toContain(genre.object.value);
});

test("generate - embeds a fresh blank node via sh:node and fakes its own properties recursively", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

        ex:Recipe a sh:NodeShape ;
            sh:property [ sh:path ex:address ; sh:node ex:AddressShape ; sh:minCount 1 ; sh:maxCount 1 ] .

        ex:AddressShape a sh:NodeShape ;
            sh:property [ sh:path ex:street ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:property [ sh:path ex:city ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("recipe1"),
    nodeShapes: [ex("Recipe")],
    seed: 1,
  });

  const [addressQuad] = dataGraph.getQuads(ex("recipe1"), ex("address"));
  expect(addressQuad.object.termType).toEqual("BlankNode");
  expect(
    dataGraph.getQuads(addressQuad.object, ex("street"))[0].object.value.length,
  ).toBeGreaterThan(0);
  expect(dataGraph.getQuads(addressQuad.object, ex("city"))[0].object.value.length).toBeGreaterThan(
    0,
  );
});

test("generate - fakes a sh:memberShape scalar array as an rdf:List", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

        ex:Person a sh:NodeShape ;
            sh:property [
                sh:path ex:scores ;
                sh:memberShape [ sh:datatype xsd:integer ; sh:minInclusive 0 ; sh:maxInclusive 10 ] ;
                sh:minCount 3 ;
                sh:maxCount 3 ;
            ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("person1"),
    nodeShapes: [ex("Person")],
    seed: 1,
  });

  const [headQuad] = dataGraph.getQuads(ex("person1"), ex("scores"));
  const values: number[] = [];
  let current = headQuad.object;
  while (!current.equals(rdf("nil"))) {
    values.push(Number(dataGraph.getQuads(current, rdf("first"))[0].object.value));
    current = dataGraph.getQuads(current, rdf("rest"))[0].object;
  }
  expect(values).toHaveLength(3);
  for (const value of values) {
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(10);
  }
});

test("generate - picks one branch of a node-level sh:or and fakes only that branch's properties", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

        ex:Recipe a sh:NodeShape ;
            sh:property [ sh:path ex:title ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:or (
                [ sh:property [ sh:path ex:meatType ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] ]
                [ sh:property [ sh:path ex:veganCertification ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] ]
            ) .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("recipe1"),
    nodeShapes: [ex("Recipe")],
    seed: 1,
  });

  expect(dataGraph.getQuads(ex("recipe1"), ex("title"))).toHaveLength(1);
  const meatType = dataGraph.getQuads(ex("recipe1"), ex("meatType"));
  const veganCertification = dataGraph.getQuads(ex("recipe1"), ex("veganCertification"));
  expect(meatType.length + veganCertification.length).toEqual(1);
});

test("generate - picks one branch of a property-level sh:or (embedded object vs. a plain string)", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

        ex:Recipe a sh:NodeShape ;
            sh:property [
                sh:path ex:address ;
                sh:minCount 1 ;
                sh:maxCount 1 ;
                sh:or (
                    [ sh:node ex:AddressShape ]
                    [ sh:datatype xsd:string ]
                ) ;
            ] .

        ex:AddressShape a sh:NodeShape ;
            sh:property [ sh:path ex:street ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("recipe1"),
    nodeShapes: [ex("Recipe")],
    seed: 1,
  });

  const [address] = dataGraph.getQuads(ex("recipe1"), ex("address"));
  expect(address).toBeDefined();
  if (address.object.termType === "BlankNode") {
    expect(dataGraph.getQuads(address.object, ex("street"))[0].object.value.length).toBeGreaterThan(
      0,
    );
  } else {
    expect(address.object.value.length).toBeGreaterThan(0);
  }
});

test("generate - is deterministic for a given seed", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

        ex:Person a sh:NodeShape ;
            sh:property [ sh:path ex:givenName ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:property [ sh:path ex:score ; sh:datatype xsd:integer ; sh:minCount 1 ; sh:maxCount 1 ] .
    `,
    "text/turtle",
  );

  const first = await generate({
    shapesGraph,
    focusNode: ex("person1"),
    nodeShapes: [ex("Person")],
    seed: 42,
  });
  const second = await generate({
    shapesGraph,
    focusNode: ex("person1"),
    nodeShapes: [ex("Person")],
    seed: 42,
  });

  expect(first.getQuads(ex("person1"), ex("givenName"))[0].object.value).toEqual(
    second.getQuads(ex("person1"), ex("givenName"))[0].object.value,
  );
  expect(first.getQuads(ex("person1"), ex("score"))[0].object.value).toEqual(
    second.getQuads(ex("person1"), ex("score"))[0].object.value,
  );
});

test("generate - leaves a plain resource reference unset when it can't be fabricated", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

        ex:Recipe a sh:NodeShape ;
            sh:property [ sh:path ex:title ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:property [ sh:path ex:author ; sh:class ex:Person ; sh:minCount 1 ; sh:maxCount 1 ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("recipe1"),
    nodeShapes: [ex("Recipe")],
    seed: 1,
  });

  expect(dataGraph.getQuads(ex("recipe1"), ex("title"))).toHaveLength(1);
  expect(dataGraph.getQuads(ex("recipe1"), ex("author"))).toHaveLength(0);
});

test("generate - resolves a plain resource reference to an existing sh:class instance already in dataGraph", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

        ex:Recipe a sh:NodeShape ;
            sh:property [ sh:path ex:title ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:property [ sh:path ex:author ; sh:class ex:Person ; sh:minCount 1 ; sh:maxCount 1 ] .
    `,
    "text/turtle",
  );

  const dataGraph = await parseRdf(
    `
        @prefix ex: <http://example.org/> .
        ex:alice a ex:Person .
        ex:bob a ex:Person .
    `,
    "text/turtle",
  );

  const result = await generate({
    shapesGraph,
    dataGraph,
    focusNode: ex("recipe1"),
    nodeShapes: [ex("Recipe")],
    seed: 1,
  });

  const [author] = result.getQuads(ex("recipe1"), ex("author"));
  expect(author).toBeDefined();
  expect([ex("alice").value, ex("bob").value]).toContain(author.object.value);
});

test("generate - resolves a plain resource reference via shui:searchQuery, not just any sh:class instance", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .

        ex:Recipe a sh:NodeShape ;
            sh:property [
                sh:path ex:author ;
                sh:class ex:Person ;
                sh:minCount 1 ;
                sh:maxCount 1 ;
                shui:searchQuery "PREFIX ex: <http://example.org/> SELECT ?value WHERE { ?value a ex:Person ; ex:featured true }" ;
            ] .
    `,
    "text/turtle",
  );

  // Both alice and bob are ex:Person instances - a plain shaclInstancesOfClass lookup couldn't
  // tell them apart, but the shui:searchQuery restricts the match to just the featured one.
  const dataGraph = await parseRdf(
    `
        @prefix ex: <http://example.org/> .
        ex:alice a ex:Person ; ex:featured true .
        ex:bob a ex:Person .
    `,
    "text/turtle",
  );

  const result = await generate({
    shapesGraph,
    dataGraph,
    focusNode: ex("recipe1"),
    nodeShapes: [ex("Recipe")],
    seed: 1,
  });

  const [author] = result.getQuads(ex("recipe1"), ex("author"));
  expect(author.object.value).toEqual(ex("alice").value);
});

test("generate - writes IRIs, subclasses of a sh:rootClass and valid durations", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

        ex:Recipe a sh:NodeShape ;
            sh:property [ sh:path ex:image ; sh:nodeKind sh:IRI ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:property [ sh:path ex:cuisine ; sh:rootClass ex:Cuisine ; sh:nodeKind sh:IRI ; sh:minCount 1 ; sh:maxCount 1 ] ;
            sh:property [ sh:path ex:cookTime ; sh:datatype xsd:duration ; sh:minCount 1 ; sh:maxCount 1 ] .

        ex:European rdfs:subClassOf ex:Cuisine .
        ex:French rdfs:subClassOf ex:European .
    `,
    "text/turtle",
  );

  for (const seed of [1, 2, 3]) {
    const dataGraph = await generate({
      shapesGraph,
      focusNode: ex("recipe1"),
      nodeShapes: [ex("Recipe")],
      seed,
    });

    const [image] = dataGraph.getQuads(ex("recipe1"), ex("image"));
    const [cuisine] = dataGraph.getQuads(ex("recipe1"), ex("cuisine"));
    const [cookTime] = dataGraph.getQuads(ex("recipe1"), ex("cookTime"));
    expect(image.object.termType).toEqual("NamedNode");
    expect([ex("European").value, ex("French").value]).toContain(cuisine.object.value);
    expect(cookTime.object.value).toMatch(/^PT(\d+H)?(\d+M)?$/);
  }
});

test("generate - writes one value for a language-tagged property with sh:uniqueLang", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .

        ex:Recipe a sh:NodeShape ;
            sh:property [ sh:path ex:name ; sh:datatype rdf:langString ; sh:uniqueLang true ; sh:minCount 2 ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("recipe1"),
    nodeShapes: [ex("Recipe")],
    contentLanguage: "nl",
    seed: 1,
  });

  const names = dataGraph.getQuads(ex("recipe1"), ex("name"));
  expect(names).toHaveLength(1);
  expect((names[0].object as { language: string }).language).toEqual("nl");
});

test("generate - respects sh:minListLength and sh:maxListLength for a sh:memberShape list", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

        ex:Recipe a sh:NodeShape ;
            sh:property [
                sh:path ex:ingredients ;
                sh:memberShape [ sh:datatype xsd:string ] ;
                sh:minListLength 2 ;
                sh:maxListLength 4 ;
            ] .
    `,
    "text/turtle",
  );

  for (const seed of [1, 2, 3, 4, 5]) {
    const dataGraph = await generate({
      shapesGraph,
      focusNode: ex("recipe1"),
      nodeShapes: [ex("Recipe")],
      seed,
    });

    const [headQuad] = dataGraph.getQuads(ex("recipe1"), ex("ingredients"));
    let length = 0;
    for (let current = headQuad.object; !current.equals(rdf("nil")); length++) {
      current = dataGraph.getQuads(current, rdf("rest"))[0].object;
    }
    expect(length).toBeGreaterThanOrEqual(2);
    expect(length).toBeLessThanOrEqual(4);
  }
});

test("generate - types the resource with the sh:targetClass of its node shapes", async () => {
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

        ex:RecipeShape a sh:NodeShape ;
            sh:targetClass ex:Recipe ;
            sh:property [ sh:path ex:title ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] .
    `,
    "text/turtle",
  );

  const dataGraph = await generate({
    shapesGraph,
    focusNode: ex("recipe1"),
    nodeShapes: [ex("RecipeShape")],
    seed: 1,
  });

  expect(dataGraph.getQuads(ex("recipe1"), rdf("type"), ex("Recipe"))).toHaveLength(1);
});

const prefixes = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix ex: <http://example.org/> .
  @prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
`;

test.each([
  ["sh:uniqueLang", "[ sh:path ex:name ; sh:uniqueLang true ; sh:minCount 1 ]"],
  ["sh:languageIn", '[ sh:path ex:name ; sh:languageIn ( "nl" "en" ) ; sh:minCount 1 ]'],
  [
    "a sh:or branch",
    "[ sh:path ex:name ; sh:minCount 1 ; sh:or ( [ sh:datatype rdf:langString ] [ sh:datatype xsd:integer ] ) ]",
  ],
  [
    "another property with the same predicate",
    `[ sh:path [ sh:alternativePath ( ex:name ex:title ) ] ; sh:minCount 1 ],
     [ sh:path ex:name ; sh:datatype rdf:langString ; sh:minCount 1 ]`,
  ],
])("generate - tags a text with the content language because of %s", async (_, properties) => {
  const shapesGraph = await parseRdf(
    `${prefixes} ex:Recipe a sh:NodeShape ; sh:property ${properties} .`,
    "text/turtle",
  );
  // Several seeds, as the branch of a sh:or is picked at random.
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const dataGraph = await generate({
      shapesGraph,
      focusNode: ex("recipe1"),
      nodeShapes: [ex("Recipe")],
      contentLanguage: "nl",
      seed,
    });
    const names = dataGraph.getQuads(ex("recipe1"), ex("name")).map(({ object }) => object);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      if (name.termType !== "Literal") throw new Error(`Not a literal: ${name.value}`);
      if (/^\d+$/.test(name.value)) expect(name.datatype.value).toMatch(/#integer$/);
      else expect(name.language).toBe("nl");
    }
  }
});

test("generate - leaves a text without a datatype untagged when nothing asks for a language", async () => {
  const dataGraph = await generate({
    shapesGraph: `${prefixes} ex:Recipe a sh:NodeShape ;
      sh:property [ sh:path ex:code ; sh:minCount 1 ],
        [ sh:path ex:name ; sh:datatype rdf:langString ; sh:minCount 1 ] .`,
    focusNode: ex("recipe1"),
    nodeShapes: [ex("Recipe")],
    contentLanguage: "nl",
    seed: 1,
  });
  const [code] = dataGraph.getQuads(ex("recipe1"), ex("code"));
  expect((code.object as { language: string }).language).toBe("");
});

const chefShapes = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix ex: <http://example.org/> .

  ex:Name a sh:NodeShape ; sh:property [ sh:path rdfs:label ] .
  ex:Chef a sh:NodeShape ;
    sh:property [
      sh:path ex:role ; sh:class ex:Role ; sh:node ex:Name ; sh:in ( ex:owner ex:cook ) ;
      sh:minCount 1 ; sh:maxCount 1 ;
    ], [
      sh:path ex:cuisine ; sh:class ex:Cuisine ; sh:node ex:Name ; sh:nodeKind sh:IRI ;
      sh:minCount 1 ; sh:maxCount 1 ;
    ] .
`;

test("generate - links to an existing resource when sh:node only describes the linked resource", async () => {
  const dataGraph = await generate({
    shapesGraph: await parseRdf(chefShapes, "text/turtle"),
    dataGraph: await parseRdf(
      `@prefix ex: <http://example.org/> . ex:basque a ex:Cuisine .`,
      "text/turtle",
    ),
    focusNode: ex("chef1"),
    nodeShapes: [ex("Chef")],
    seed: 1,
  });

  const [role] = dataGraph.getQuads(ex("chef1"), ex("role"));
  expect([ex("owner").value, ex("cook").value]).toContain(role.object.value);
  expect(role.object.termType).toBe("NamedNode");
  const [cuisine] = dataGraph.getQuads(ex("chef1"), ex("cuisine"));
  expect(cuisine.object).toEqual(ex("basque"));
});

test("generate - leaves a link unset when there is no resource to link to", async () => {
  const dataGraph = await generate({
    shapesGraph: await parseRdf(chefShapes, "text/turtle"),
    focusNode: ex("chef1"),
    nodeShapes: [ex("Chef")],
    seed: 1,
  });

  expect(dataGraph.getQuads(ex("chef1"), ex("cuisine"))).toEqual([]);
});

const generateFrom = async (properties: string, seed: number) =>
  generate({
    shapesGraph: await parseRdf(
      `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        ex:Proof sh:property [ sh:path ex:page ; sh:datatype xsd:integer ; sh:minCount 1 ; sh:maxCount 1 ] .
        ex:Shape sh:property ${properties} .
      `,
      "text/turtle",
    ),
    focusNode: ex("thing"),
    nodeShapes: [ex("Shape")],
    seed,
  });

test("generate - leaves a property unset when no default value fits its sh:pattern", async () => {
  const dataGraph = await generateFrom(
    `[ sh:path ex:hours ; sh:datatype xsd:string ; sh:pattern "^[A-Z][a-z] [0-9]{2}:00$" ; sh:minCount 1 ],
     [ sh:path ex:word ; sh:datatype xsd:string ; sh:pattern "^[a-z ]+$" ; sh:minCount 1 ]`,
    1,
  );
  expect(dataGraph.getQuads(ex("thing"), ex("hours"))).toEqual([]);
  expect(dataGraph.getQuads(ex("thing"), ex("word")).length).toBeGreaterThan(0);
});

test("generate - puts values in the order of sh:lessThanOrEquals", async () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const dataGraph = await generateFrom(
      `[ sh:path ex:booked ; sh:datatype xsd:integer ; sh:minCount 1 ; sh:maxCount 1 ; sh:lessThanOrEquals ex:seats ],
       [ sh:path ex:seats ; sh:datatype xsd:integer ; sh:minCount 1 ; sh:maxCount 1 ]`,
      seed,
    );
    const value = (name: string) =>
      Number(dataGraph.getQuads(ex("thing"), ex(name))[0].object.value);
    expect(value("booked")).toBeLessThanOrEqual(value("seats"));
  }
});

test("generate - skips a property whose path has no one place to write to", async () => {
  const dataGraph = await generateFrom(
    `[ sh:path [ sh:alternativePath ( ex:partOf [ sh:inversePath ex:hasPart ] ) ] ; sh:nodeKind sh:IRI ; sh:minCount 1 ],
     [ sh:path ex:word ; sh:datatype xsd:string ; sh:minCount 1 ]`,
    1,
  );
  expect(dataGraph.getQuads(ex("thing"), ex("partOf"))).toEqual([]);
  expect(dataGraph.getQuads(ex("thing"), ex("word")).length).toBeGreaterThan(0);
});

test("generate - reifies a statement that sh:reificationRequired asks it for", async () => {
  const dataGraph = await generateFrom(
    `[ sh:path ex:claim ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ;
       sh:reifierShape ex:Proof ; sh:reificationRequired true ]`,
    1,
  );
  const [reifies] = dataGraph.getQuads(null, rdf("reifies"));
  expect(reifies.object.termType).toBe("Quad");
  expect(dataGraph.getQuads(reifies.subject, ex("page"))).toHaveLength(1);
});

test("generate - skips a property whose path repeats a step on the way", async () => {
  const dataGraph = await generate({
    shapesGraph: await parseRdf(
      `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .

        ex:Recipe a sh:NodeShape ;
          sh:property
            [ sh:path ( ex:line [ sh:zeroOrMorePath ex:next ] ex:ingredient ) ; sh:minCount 1 ],
            [ sh:path ex:title ; sh:minCount 1 ; sh:maxCount 1 ] .
      `,
      "text/turtle",
    ),
    focusNode: ex("recipe1"),
    nodeShapes: [ex("Recipe")],
    seed: 1,
  });

  expect(dataGraph.getQuads(ex("recipe1"), ex("line"))).toHaveLength(0);
  expect(dataGraph.getQuads(ex("recipe1"), ex("title"))).toHaveLength(1);
});
