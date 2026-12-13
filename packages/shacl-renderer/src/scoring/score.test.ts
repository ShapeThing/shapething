import { describe, expect, test } from "vite-plus/test";
import type { Term } from "@rdfjs/types";
import type { WidgetReport } from "@/scoring/report.ts";
import { accept, score, scoreIterator, select } from "@/scoring/score.ts";
import { MalformedWidgetMatcherError } from "@/scoring/validateMatchers.ts";
import { validate } from "@/validation/validate.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { ex, queryPrefixes, shui } from "@/helpers/namespaces.ts";
import { defaultWidgets, getScoringGraph } from "@/widgets/registry.ts";
import { factory } from "@/helpers/factory.ts";

test("returns the single highest-scoring widget when best is true", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:widgetAScore a shui:WidgetScore ;
            shui:widget ex:WidgetA ;
            shui:score 5 .

        ex:widgetBScore a shui:WidgetScore ;
            shui:widget ex:WidgetB ;
            shui:score 9 .
    `,
    "text/turtle",
  );

  const result = await select({
    focusNode: ex("Alice"),
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    scoringGraph,
    mode: "edit",
    isImplemented: () => true,
    report: () => {},
  });

  expect(result).toBeDefined();
  expect(result?.value).toBe(ex("WidgetB").value);
});

test("returns undefined when best is true and no widget matches", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        @prefix ex: <http://example.org/> .

        ex:isBoolean a sh:NodeShape ;
            sh:datatype xsd:boolean .

        ex:booleanWidgetScore a shui:WidgetScore ;
            shui:widget ex:BooleanWidget ;
            shui:score 20 ;
            shui:dataGraphShape ex:isBoolean .
    `,
    "text/turtle",
  );

  const dataGraph = await parseRdf(
    `
        @prefix ex: <http://example.org/> .
        ex:Alice ex:name "Alice" .
    `,
    "text/turtle",
  );
  const [nameQuad] = dataGraph.getQuads(ex("Alice"), ex("name"));
  const focusNode = nameQuad.object;

  const result = await score({
    focusNode,
    dataGraph,
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    scoringGraph,
  });

  expect(result).toHaveLength(0);
});

test("orders matches by descending score, tie-broken by widget IRI, when best is false", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:widgetBScore a shui:WidgetScore ; shui:widget ex:WidgetB ; shui:score 5 .
        ex:widgetAScore a shui:WidgetScore ; shui:widget ex:WidgetA ; shui:score 5 .
        ex:widgetCScore a shui:WidgetScore ; shui:widget ex:WidgetC ; shui:score 9 .
    `,
    "text/turtle",
  );

  const results = await score({
    focusNode: ex("Alice"),
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    scoringGraph,
  });

  expect(results.map((result) => result.widget.value)).toEqual([
    ex("WidgetC").value,
    ex("WidgetA").value,
    ex("WidgetB").value,
  ]);
});

test("excludes widgets whose data graph shape does not conform to the value, even when best is false", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        @prefix ex: <http://example.org/> .

        ex:isBoolean a sh:NodeShape ;
            sh:datatype xsd:boolean .

        ex:booleanWidgetScore a shui:WidgetScore ;
            shui:widget ex:BooleanWidget ;
            shui:score 20 ;
            shui:dataGraphShape ex:isBoolean .

        ex:textWidgetScore a shui:WidgetScore ;
            shui:widget ex:TextWidget ;
            shui:score 5 .
    `,
    "text/turtle",
  );

  const dataGraph = await parseRdf(
    `
        @prefix ex: <http://example.org/> .
        ex:Alice ex:name "Alice" .
    `,
    "text/turtle",
  );
  // The literal value being scored - a plain string, so it does not conform to ex:isBoolean.
  const [nameQuad] = dataGraph.getQuads(ex("Alice"), ex("name"));
  const focusNode = nameQuad.object;

  const results = await score({
    focusNode,
    dataGraph,
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    scoringGraph,
  });

  expect(results.map((result) => result.widget.value)).toEqual([ex("TextWidget").value]);
});

test("includes a widget whose data graph shape does conform to a literal value", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        @prefix ex: <http://example.org/> .

        ex:isBoolean a sh:NodeShape ;
            sh:datatype xsd:boolean .

        ex:booleanWidgetScore a shui:WidgetScore ;
            shui:widget ex:BooleanWidget ;
            shui:score 20 ;
            shui:dataGraphShape ex:isBoolean .
    `,
    "text/turtle",
  );

  const dataGraph = await parseRdf(
    `
        @prefix ex: <http://example.org/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        ex:Alice ex:isActive true .
    `,
    "text/turtle",
  );
  const [isActiveQuad] = dataGraph.getQuads(ex("Alice"), ex("isActive"));
  const focusNode = isActiveQuad.object;

  const results = await score({
    focusNode,
    dataGraph,
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    scoringGraph,
  });

  expect(results.map((result) => result.widget.value)).toEqual([ex("BooleanWidget").value]);
});

test("excludes widgets whose shapes graph shape does not conform to the property shape", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:hasClassConstraint a sh:NodeShape ;
            sh:property [
                sh:path sh:class ;
                sh:minCount 1 ;
            ] .

        ex:instancesSelectScore a shui:WidgetScore ;
            shui:widget ex:InstancesSelectWidget ;
            shui:score 15 ;
            shui:shapesGraphShape ex:hasClassConstraint .
    `,
    "text/turtle",
  );

  // A property shape with no sh:class - does not conform to ex:hasClassConstraint.
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        ex:ownerShape a sh:PropertyShape ;
            sh:path ex:owner .
    `,
    "text/turtle",
  );

  const results = await score({
    focusNode: ex("Alice"),
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("ownerShape"),
    shapesGraph,
    scoringGraph,
  });

  expect(results).toHaveLength(0);
});

test("includes a widget whose shapes graph shape does conform to the property shape", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:hasClassConstraint a sh:NodeShape ;
            sh:property [
                sh:path sh:class ;
                sh:minCount 1 ;
            ] .

        ex:instancesSelectScore a shui:WidgetScore ;
            shui:widget ex:InstancesSelectWidget ;
            shui:score 15 ;
            shui:shapesGraphShape ex:hasClassConstraint .
    `,
    "text/turtle",
  );

  // A property shape with sh:class - conforms to ex:hasClassConstraint.
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        ex:ownerShape a sh:PropertyShape ;
            sh:path ex:owner ;
            sh:class ex:Person .
    `,
    "text/turtle",
  );

  const results = await score({
    focusNode: ex("Alice"),
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("ownerShape"),
    shapesGraph,
    scoringGraph,
  });

  expect(results.map((result) => result.widget.value)).toEqual([ex("InstancesSelectWidget").value]);
});

test("excludes a widget score that only has a data graph shape when no focus node is given", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        @prefix ex: <http://example.org/> .

        ex:isString a sh:NodeShape ; sh:datatype xsd:string .

        ex:widgetScore a shui:WidgetScore ;
            shui:widget ex:SomeWidget ;
            shui:score 5 ;
            shui:dataGraphShape ex:isString .
    `,
    "text/turtle",
  );

  const results = await score({
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    scoringGraph,
  });

  expect(results).toHaveLength(0);
});

test("validate conforms a genuine sh:nodeKind check against a focus node absent from the target graph", async () => {
  // Mirrors widgets/defaultTerm.ts's defaultTermFromShape(): an in-memory-only placeholder term
  // (e.g. factory.namedNode("")) used to re-resolve a widget for an unset property, never written
  // into dataGraph - validate() must check it for real against shapeNode, not auto-reject it
  // purely for being absent from the graph.
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        ex:isIRI a sh:NodeShape ; sh:nodeKind sh:IRI .
    `,
    "text/turtle",
  );

  // Non-empty, but the focus nodes below appear nowhere in it - as subject or object.
  const targetGraph = await parseRdf(
    `
        @prefix ex: <http://example.org/> .
        ex:Alice ex:name "Alice" .
    `,
    "text/turtle",
  );

  const placeholderIRI = factory.namedNode("");
  expect(
    await validate({
      focusNode: placeholderIRI,
      targetGraph,
      shapeNode: ex("isIRI"),
      shapesGraph,
    }),
  ).toBe(true);

  // Proves this now validates real sh:nodeKind semantics, not "anything absent passes": a
  // disconnected BlankNode genuinely does not conform to sh:nodeKind sh:IRI.
  const placeholderBlankNode = factory.blankNode();
  expect(
    await validate({
      focusNode: placeholderBlankNode,
      targetGraph,
      shapeNode: ex("isIRI"),
      shapesGraph,
    }),
  ).toBe(false);
});

test("validation step 2: a non-literal focus node that occurs nowhere in the data graph never matches a data graph shape; one that occurs as a subject or an object does", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:isIRI a sh:NodeShape ; sh:nodeKind sh:IRI .

        ex:iriWidgetScore a shui:WidgetScore ;
            shui:widget ex:IRIWidget ;
            shui:score 20 ;
            shui:dataGraphShape ex:isIRI .
    `,
    "text/turtle",
  );

  // ex:Alice occurs as a subject, ex:Bob only as an object, the empty IRI not at all.
  const dataGraph = await parseRdf(
    `
        @prefix ex: <http://example.org/> .
        ex:Alice ex:knows ex:Bob .
    `,
    "text/turtle",
  );
  const inputs = {
    dataGraph,
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    scoringGraph,
  };

  const widgets = async (focusNode: Term) =>
    (await score({ ...inputs, focusNode })).map(({ widget }) => widget.value);
  expect(await widgets(factory.namedNode(""))).toEqual([]);
  expect(await widgets(ex("Alice"))).toEqual([ex("IRIWidget").value]);
  expect(await widgets(ex("Bob"))).toEqual([ex("IRIWidget").value]);
});

test("validation step 2 doesn't apply to a literal: one that occurs nowhere in the data graph still matches", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        @prefix ex: <http://example.org/> .

        ex:isString a sh:NodeShape ; sh:datatype xsd:string .

        ex:stringWidgetScore a shui:WidgetScore ;
            shui:widget ex:StringWidget ;
            shui:score 20 ;
            shui:dataGraphShape ex:isString .
    `,
    "text/turtle",
  );

  const results = await score({
    focusNode: factory.literal("not in the data"),
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    scoringGraph,
  });

  expect(results.map(({ widget }) => widget.value)).toEqual([ex("StringWidget").value]);
});

test("accept rejects a widget whose WidgetAcceptMatcher data graph shape gets a focus node that occurs nowhere in the data graph (validation step 2)", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:isIRI a sh:NodeShape ; sh:nodeKind sh:IRI .

        ex:someWidgetAcceptMatcher a shui:WidgetAcceptMatcher ;
            shui:widget ex:SomeWidget ;
            shui:dataGraphShape ex:isIRI .
    `,
    "text/turtle",
  );

  const dataGraph = await parseRdf(
    `
        @prefix ex: <http://example.org/> .
        ex:Alice ex:knows ex:Bob .
    `,
    "text/turtle",
  );
  const inputs = {
    dataGraph,
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    widget: ex("SomeWidget"),
    scoringGraph,
  };

  expect(await accept({ ...inputs, focusNode: ex("Carol") })).toBe(false);
  expect(await accept({ ...inputs, focusNode: ex("Bob") })).toBe(true);
  expect(await accept({ ...inputs, focusNode: ex("Alice") })).toBe(true);
});

test("includes a widget score that combines a data graph shape with a shapes graph shape when no focus node is given, once its shapes graph shape half passes", async () => {
  // Per spec (Matcher Function, step 1 & 4): the no-focus-node early exclusion only applies to a
  // rule with a dataGraphShape and *no* shapesGraphShape at all - a rule combining both (e.g. a
  // built-in editor's own score.ttl band-40 rule pairing shui:editor's shapesGraphShape check
  // with a dataGraphShape type check) matches on its shapesGraphShape half alone once there's no
  // value to check the dataGraphShape half against, so an explicitly-declared editor still shows
  // up before any value exists.
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
        @prefix ex: <http://example.org/> .

        ex:isString a sh:NodeShape ;
            sh:datatype xsd:string .

        ex:hasClassConstraint a sh:NodeShape ;
            sh:property [
                sh:path sh:class ;
                sh:minCount 1 ;
            ] .

        ex:widgetScore a shui:WidgetScore ;
            shui:widget ex:SomeWidget ;
            shui:score 30 ;
            shui:dataGraphShape ex:isString ;
            shui:shapesGraphShape ex:hasClassConstraint .
    `,
    "text/turtle",
  );

  // A property shape that DOES conform to the shapesGraphShape half (sh:class) - only the
  // dataGraphShape half (isString) is left unverifiable with no focus node.
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        ex:ownerShape a sh:PropertyShape ;
            sh:path ex:owner ;
            sh:class ex:Person .
    `,
    "text/turtle",
  );

  const results = await score({
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("ownerShape"),
    shapesGraph,
    scoringGraph,
  });

  expect(results.map((result) => result.widget.value)).toEqual([ex("SomeWidget").value]);
});

test("includes a widget score with only a shapes graph shape when no focus node is given", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:hasClassConstraint a sh:NodeShape ;
            sh:property [
                sh:path sh:class ;
                sh:minCount 1 ;
            ] .

        ex:widgetScore a shui:WidgetScore ;
            shui:widget ex:SomeWidget ;
            shui:score 5 ;
            shui:shapesGraphShape ex:hasClassConstraint .
    `,
    "text/turtle",
  );

  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        ex:ownerShape a sh:PropertyShape ;
            sh:path ex:owner ;
            sh:class ex:Person .
    `,
    "text/turtle",
  );

  const results = await score({
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("ownerShape"),
    shapesGraph,
    scoringGraph,
  });

  expect(results.map((result) => result.widget.value)).toEqual([ex("SomeWidget").value]);
});

const MATCHER_PREFIXES = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix ex: <http://example.org/> .
  ex:anyShape a sh:NodeShape .
`;

const emptyInputs = async (scoringGraph: Awaited<ReturnType<typeof parseRdf>>) => ({
  dataGraph: await parseRdf("", "text/turtle"),
  shapeNode: ex("SomeShape"),
  shapesGraph: await parseRdf("", "text/turtle"),
  scoringGraph,
});

// SHACL UI 4.5.1 / 4.7: a scoring graph with a matcher that doesn't conform to the matcher
// validation shapes makes the score function raise an error.
for (const [name, matcher] of [
  ["a WidgetScore without a widget", "ex:m a shui:WidgetScore ; shui:score 5 ."],
  [
    "a WidgetScore with two widgets",
    "ex:m a shui:WidgetScore ; shui:widget ex:A, ex:B ; shui:score 5 .",
  ],
  [
    "a WidgetScore with a literal widget",
    'ex:m a shui:WidgetScore ; shui:widget "ex:A" ; shui:score 5 .',
  ],
  ["a WidgetScore without a score", "ex:m a shui:WidgetScore ; shui:widget ex:A ."],
  [
    "a WidgetScore with two scores",
    "ex:m a shui:WidgetScore ; shui:widget ex:A ; shui:score 5, 6 .",
  ],
  [
    "a WidgetScore with a string score",
    'ex:m a shui:WidgetScore ; shui:widget ex:A ; shui:score "5" .',
  ],
  [
    "a WidgetScore with an xsd:double score",
    "ex:m a shui:WidgetScore ; shui:widget ex:A ; shui:score 5e0 .",
  ],
  [
    "a WidgetScore with an ill-formed decimal",
    'ex:m a shui:WidgetScore ; shui:widget ex:A ; shui:score "abc"^^xsd:decimal .',
  ],
  [
    "a WidgetScore with a literal shape",
    'ex:m a shui:WidgetScore ; shui:widget ex:A ; shui:score 5 ; shui:dataGraphShape "x" .',
  ],
  [
    "a WidgetScore referencing a shape that isn't in the scoring graph",
    "ex:m a shui:WidgetScore ; shui:widget ex:A ; shui:score 5 ; shui:shapesGraphShape ex:missing .",
  ],
  [
    "a WidgetAcceptMatcher with a score",
    "ex:m a shui:WidgetAcceptMatcher ; shui:widget ex:A ; shui:score 5 .",
  ],
  [
    "a WidgetAcceptMatcher without a widget",
    "ex:m a shui:WidgetAcceptMatcher ; shui:dataGraphShape ex:anyShape .",
  ],
]) {
  test(`score() raises an error for ${name}`, async () => {
    const scoringGraph = await parseRdf(`${MATCHER_PREFIXES}${matcher}`, "text/turtle");
    await expect(score(await emptyInputs(scoringGraph))).rejects.toThrow(
      MalformedWidgetMatcherError,
    );
  });
}

test("score() accepts well-formed matchers with xsd:integer and xsd:decimal scores and several shapes", async () => {
  const scoringGraph = await parseRdf(
    `${MATCHER_PREFIXES}
      ex:a a shui:WidgetScore ; shui:widget ex:A ; shui:score 5 ;
        shui:shapesGraphShape ex:anyShape, [ a sh:NodeShape ] .
      ex:b a shui:WidgetScore ; shui:widget ex:B ; shui:score -2.5 .
      ex:c a shui:WidgetAcceptMatcher ; shui:widget ex:A .
    `,
    "text/turtle",
  );
  await expect(score(await emptyInputs(scoringGraph))).resolves.toBeDefined();
});

test("scores compare as exact decimals: 20.0 ties with 20 and falls back to the widget IRI", async () => {
  const scoringGraph = await parseRdf(
    `${MATCHER_PREFIXES}
      ex:b a shui:WidgetScore ; shui:widget ex:B ; shui:score 20.0 .
      ex:a a shui:WidgetScore ; shui:widget ex:A ; shui:score 20 .
      ex:c a shui:WidgetScore ; shui:widget ex:C ; shui:score 20.000000000000000001 .
      ex:d a shui:WidgetScore ; shui:widget ex:D ; shui:score 19.999999999999999999 .
    `,
    "text/turtle",
  );
  const results = await score(await emptyInputs(scoringGraph));
  expect(results.map(({ widget }) => widget.value)).toEqual(
    ["C", "A", "B", "D"].map((name) => ex(name).value),
  );
});

test("equal scores are ordered by the widget IRI's Unicode code points, not UTF-16 code units", async () => {
  // U+FF5E sorts before U+1F600 by code point, but after it by UTF-16 code unit (the astral
  // character's high surrogate is U+D83D).
  const tilde = "http://example.org/\u{FF5E}";
  const emoji = "http://example.org/\u{1F600}";
  const scoringGraph = await parseRdf(
    `${MATCHER_PREFIXES}
      ex:emoji a shui:WidgetScore ; shui:widget <${emoji}> ; shui:score 5 .
      ex:tilde a shui:WidgetScore ; shui:widget <${tilde}> ; shui:score 5 .
    `,
    "text/turtle",
  );
  const results = await score(await emptyInputs(scoringGraph));
  expect(results.map(({ widget }) => widget.value)).toEqual([tilde, emoji]);
});

test("two WidgetScores of one widget with the same score are ordered by their own IRI", async () => {
  const scoringGraph = await parseRdf(
    `${MATCHER_PREFIXES}
      ex:second a shui:WidgetScore ; shui:widget ex:A ; shui:score 5 .
      ex:first a shui:WidgetScore ; shui:widget ex:A ; shui:score 5 .
    `,
    "text/turtle",
  );
  const results = await score(await emptyInputs(scoringGraph));
  expect(results.map(({ widgetScore }) => widgetScore.value)).toEqual([
    ex("first").value,
    ex("second").value,
  ]);
});

test("a widget with several WidgetAcceptMatchers is accepted only when every one of them accepts it", async () => {
  const scoringGraph = await parseRdf(
    `${MATCHER_PREFIXES}
      ex:isLiteral a sh:NodeShape ; sh:nodeKind sh:Literal .
      ex:isString a sh:NodeShape ; sh:datatype xsd:string .
      ex:score a shui:WidgetScore ; shui:widget ex:A ; shui:score 5 .
      ex:literalOnly a shui:WidgetAcceptMatcher ; shui:widget ex:A ; shui:dataGraphShape ex:isLiteral .
      ex:stringOnly a shui:WidgetAcceptMatcher ; shui:widget ex:A ; shui:dataGraphShape ex:isString .
    `,
    "text/turtle",
  );
  const inputs = await emptyInputs(scoringGraph);
  expect(await score({ ...inputs, focusNode: factory.literal("text") })).toHaveLength(1);
  expect(
    await score({
      ...inputs,
      focusNode: factory.literal(
        "5",
        factory.namedNode("http://www.w3.org/2001/XMLSchema#integer"),
      ),
    }),
  ).toHaveLength(0);
});

test("scoreIterator yields the same results, in the same order, as score()", async () => {
  const scoringGraph = await getScoringGraph("edit", defaultWidgets);
  const shapesGraph = await parseRdf(
    `
      @prefix sh: <http://www.w3.org/ns/shacl#> .
      @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
      @prefix ex: <http://example.org/> .
      ex:shape a sh:PropertyShape ; sh:path ex:name ; sh:datatype xsd:string .
    `,
    "text/turtle",
  );
  const inputs = {
    focusNode: factory.literal("Ada"),
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("shape"),
    shapesGraph,
    scoringGraph,
  };
  const lazy = [];
  for await (const result of scoreIterator(inputs)) lazy.push(result);
  expect(lazy).toEqual(await score(inputs));
  expect(lazy.length).toBeGreaterThan(1);
});

test("score() raises an error when a mandatory input is missing", async () => {
  const scoringGraph = await parseRdf(MATCHER_PREFIXES, "text/turtle");
  const inputs = await emptyInputs(scoringGraph);
  await expect(score({ ...inputs, shapeNode: undefined as never })).rejects.toThrow(
    "missing mandatory input(s) shapeNode",
  );
});

test("includes a widget whose shapes graph shape uses sh:not when the property shape has no sh:class", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:hasClassConstraint a sh:NodeShape ;
            sh:property [
                sh:path sh:class ;
                sh:minCount 1 ;
            ] .

        ex:hasNoClassConstraint a sh:NodeShape ;
            sh:not ex:hasClassConstraint .

        ex:iriEditorScore a shui:WidgetScore ;
            shui:widget ex:IRIEditor ;
            shui:score 10 ;
            shui:shapesGraphShape ex:hasNoClassConstraint .
    `,
    "text/turtle",
  );

  // Property shape with no sh:class - should conform to ex:hasNoClassConstraint.
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        ex:nameShape a sh:PropertyShape ;
            sh:path ex:name ;
            sh:nodeKind sh:IRI .
    `,
    "text/turtle",
  );

  const results = await score({
    focusNode: ex("Alice"),
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("nameShape"),
    shapesGraph,
    scoringGraph,
  });

  expect(results.map((result) => result.widget.value)).toEqual([ex("IRIEditor").value]);
});

test("excludes a widget whose shapes graph shape uses sh:not when the property shape has sh:class", async () => {
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:hasClassConstraint a sh:NodeShape ;
            sh:property [
                sh:path sh:class ;
                sh:minCount 1 ;
            ] .

        ex:hasNoClassConstraint a sh:NodeShape ;
            sh:not ex:hasClassConstraint .

        ex:iriEditorScore a shui:WidgetScore ;
            shui:widget ex:IRIEditor ;
            shui:score 10 ;
            shui:shapesGraphShape ex:hasNoClassConstraint .
    `,
    "text/turtle",
  );

  // Property shape WITH sh:class - should NOT conform to ex:hasNoClassConstraint.
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        ex:ownerShape a sh:PropertyShape ;
            sh:path ex:owner ;
            sh:nodeKind sh:IRI ;
            sh:class ex:Person .
    `,
    "text/turtle",
  );

  const results = await score({
    focusNode: ex("Alice"),
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("ownerShape"),
    shapesGraph,
    scoringGraph,
  });

  expect(results).toHaveLength(0);
});

test("accept returns false for a WidgetAcceptMatcher whose shape can never conform", async () => {
  // An empty shape has no constraints, so every node conforms to it - negating it with sh:not
  // means no node, regardless of value, can ever conform to ex:neverConforms.
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:neverConforms a sh:NodeShape ;
            sh:not [ a sh:NodeShape ] .

        ex:someWidgetAcceptMatcher a shui:WidgetAcceptMatcher ;
            shui:widget ex:SomeWidget ;
            shui:dataGraphShape ex:neverConforms .
    `,
    "text/turtle",
  );

  const dataGraph = await parseRdf(
    `
        @prefix ex: <http://example.org/> .
        ex:Alice ex:name "Alice" .
    `,
    "text/turtle",
  );
  const [nameQuad] = dataGraph.getQuads(ex("Alice"), ex("name"));
  const focusNode = nameQuad.object;

  const result = await accept({
    focusNode,
    dataGraph,
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    widget: ex("SomeWidget"),
    scoringGraph,
  });

  expect(result).toBe(false);
});

test("excludes a widget when the property shape has sh:class, even when sh:not is combined with another shapesGraphShape", async () => {
  // This tests the multi-shapesGraphShape scenario that matches the real IRIEditor score.ttl:
  //   shui:shapesGraphShape shui:hasNodeKindIRIConstraint, shui:hasNoClassConstraint ;
  // Both constraints must be satisfied — a shape with sh:nodeKind sh:IRI but also sh:class
  // should NOT match, because hasNoClassConstraint (sh:not hasClassConstraint) is violated.
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:hasNodeKindIRIConstraint a sh:NodeShape ;
            sh:property [
                sh:path sh:nodeKind ;
                sh:minCount 1 ;
                sh:hasValue sh:IRI ;
            ] .

        ex:hasClassConstraint a sh:NodeShape ;
            sh:property [
                sh:path sh:class ;
                sh:minCount 1 ;
            ] .

        ex:hasNoClassConstraint a sh:NodeShape ;
            sh:not ex:hasClassConstraint .

        ex:iriEditorScore a shui:WidgetScore ;
            shui:widget ex:IRIEditor ;
            shui:score 10 ;
            shui:shapesGraphShape ex:hasNodeKindIRIConstraint, ex:hasNoClassConstraint .
    `,
    "text/turtle",
  );

  // Property shape with sh:nodeKind sh:IRI AND sh:class — satisfies hasNodeKindIRIConstraint
  // but violates hasNoClassConstraint.
  const shapesGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix ex: <http://example.org/> .
        ex:ownerShape a sh:PropertyShape ;
            sh:path ex:owner ;
            sh:nodeKind sh:IRI ;
            sh:class ex:Person .
    `,
    "text/turtle",
  );

  const results = await score({
    focusNode: ex("Alice"),
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("ownerShape"),
    shapesGraph,
    scoringGraph,
  });

  expect(results).toHaveLength(0);
});

test("select() breaks an equal-score tie by widget IRI, not by the order rules appear in the scoring graph", async () => {
  // Declared B-before-A on purpose: store/quad order must not decide the winner.
  const scoringGraph = await parseRdf(
    `
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:widgetBScore a shui:WidgetScore ; shui:widget ex:WidgetB ; shui:score 5 .
        ex:widgetAScore a shui:WidgetScore ; shui:widget ex:WidgetA ; shui:score 5 .
        ex:widgetCScore a shui:WidgetScore ; shui:widget ex:WidgetC ; shui:score 1 .
    `,
    "text/turtle",
  );

  const result = await select({
    focusNode: ex("Alice"),
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    scoringGraph,
    mode: "edit",
    isImplemented: () => true,
    report: () => {},
  });

  expect(result?.value).toBe(ex("WidgetA").value);
});

// The bundled editors' own score.ttl rules, end to end: each case below is a genuine tie at the top
// score between two built-in editors, decided only by IRI order.
async function selectBundledEditor(propertyShapeTurtle: string, valueTurtle: string) {
  const shapesGraph = await parseRdf(
    `${queryPrefixes}
    ex:property ${propertyShapeTurtle} .`,
    "text/turtle",
  );
  const dataGraph = await parseRdf(
    `${queryPrefixes}\nex:Alice ex:value ${valueTurtle} .`,
    "text/turtle",
  );
  const [valueQuad] = dataGraph.getQuads(ex("Alice"), ex("value"));
  return select({
    focusNode: valueQuad.object,
    dataGraph,
    shapeNode: ex("property"),
    shapesGraph,
    scoringGraph: await getScoringGraph("edit", defaultWidgets),
    mode: "edit",
    isImplemented: () => true,
    report: () => {},
  });
}

test("select() picks TextAreaEditor over TextFieldEditor (both 30) for a sh:singleLine false string", async () => {
  const result = await selectBundledEditor(
    `sh:path ex:value ; sh:datatype xsd:string ; sh:singleLine false`,
    `"Some text"`,
  );
  expect(result?.value).toBe(shui("TextAreaEditor").value);
});

test("select() still picks TextFieldEditor for a plain string with no sh:singleLine false", async () => {
  const result = await selectBundledEditor(
    `sh:path ex:value ; sh:datatype xsd:string`,
    `"Some text"`,
  );
  expect(result?.value).toBe(shui("TextFieldEditor").value);
});

test("select() picks TextAreaWithLangEditor over TextFieldWithLangEditor (both 30) for a sh:singleLine false langString", async () => {
  const result = await selectBundledEditor(
    `sh:path ex:value ; sh:datatype rdf:langString ; sh:singleLine false`,
    `"Some text"@en`,
  );
  expect(result?.value).toBe(shui("TextAreaWithLangEditor").value);
});

test("select() picks AutoCompleteEditor over EnumSelectEditor/InstancesSelectEditor (all 40) for a sh:class IRI value", async () => {
  const result = await selectBundledEditor(
    `sh:path ex:value ; sh:class ex:Person ; sh:nodeKind sh:IRI`,
    `ex:Bob`,
  );
  expect(result?.value).toBe(shui("AutoCompleteEditor").value);
});

async function selectBundledViewer(propertyShapeTurtle: string, valueTurtle: string) {
  const shapesGraph = await parseRdf(
    `${queryPrefixes}
    ex:property ${propertyShapeTurtle} .`,
    "text/turtle",
  );
  const dataGraph = await parseRdf(
    `${queryPrefixes}\nex:Alice ex:value ${valueTurtle} .`,
    "text/turtle",
  );
  const [valueQuad] = dataGraph.getQuads(ex("Alice"), ex("value"));
  return select({
    focusNode: valueQuad.object,
    dataGraph,
    shapeNode: ex("property"),
    shapesGraph,
    scoringGraph: await getScoringGraph("view", defaultWidgets),
    mode: "view",
    isImplemented: () => true,
    report: () => {},
  });
}

// An image URL is shown as the image, also when it is an xsd:anyURI literal - which HyperlinkViewer
// matches too, at a lower score.
test("select() picks ImageViewer over HyperlinkViewer for an xsd:anyURI image URL", async () => {
  const result = await selectBundledViewer(
    `sh:path ex:value`,
    `"https://example.org/picture.jpg"^^xsd:anyURI`,
  );
  expect(result?.value).toBe(shui("ImageViewer").value);
});

test("select() still picks HyperlinkViewer for an xsd:anyURI that is not an image", async () => {
  const result = await selectBundledViewer(
    `sh:path ex:value`,
    `"https://example.org/page"^^xsd:anyURI`,
  );
  expect(result?.value).toBe(shui("HyperlinkViewer").value);
});

test("accept returns true without a focus node for a WidgetAcceptMatcher with only a data graph shape", async () => {
  // Spec (Accept Function): without a value only the shui:shapesGraphShape is checked.
  const scoringGraph = await parseRdf(
    `
        @prefix sh: <http://www.w3.org/ns/shacl#> .
        @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
        @prefix ex: <http://example.org/> .

        ex:neverConforms a sh:NodeShape ;
            sh:not [ a sh:NodeShape ] .

        ex:someWidgetAcceptMatcher a shui:WidgetAcceptMatcher ;
            shui:widget ex:SomeWidget ;
            shui:dataGraphShape ex:neverConforms .
    `,
    "text/turtle",
  );

  const result = await accept({
    dataGraph: await parseRdf("", "text/turtle"),
    shapeNode: ex("SomeShape"),
    shapesGraph: await parseRdf("", "text/turtle"),
    widget: ex("SomeWidget"),
    scoringGraph,
  });

  expect(result).toBe(true);
});

// Widget selection (SHACL UI 5) and its reports.
describe("select()", () => {
  const scoringTurtle = `
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
    @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
    @prefix ex: <http://example.org/> .
    ex:isString a sh:NodeShape ; sh:datatype xsd:string .
    ex:best a shui:WidgetScore ; shui:widget ex:Unimplemented ; shui:score 30 .
    ex:good a shui:WidgetScore ; shui:widget ex:Implemented ; shui:score 20 .
    ex:pickyAccept a shui:WidgetAcceptMatcher ; shui:widget ex:Picky ; shui:dataGraphShape ex:isString .
  `;

  async function run(shapeTurtle: string, focusNode?: Term) {
    const reports: WidgetReport[] = [];
    const shapesGraph = await parseRdf(
      `@prefix shui: <http://www.w3.org/ns/shacl-ui/> .
       @prefix ex: <http://example.org/> .
       ex:shape ex:p ex:o ${shapeTurtle} .`,
      "text/turtle",
    );
    const widget = await select({
      focusNode,
      dataGraph: await parseRdf("", "text/turtle"),
      shapeNode: ex("shape"),
      shapesGraph,
      scoringGraph: await parseRdf(scoringTurtle, "text/turtle"),
      mode: "edit",
      isImplemented: (w) => w.value !== ex("Unimplemented").value,
      report: (r) => reports.push(r),
    });
    return {
      widget: widget?.value,
      kinds: reports.map((r) => r.kind),
      reports,
    };
  }

  test("skips and reports a better scoring widget that isn't implemented", async () => {
    const { widget, reports } = await run("");
    expect(widget).toBe(ex("Implemented").value);
    expect(reports).toMatchObject([{ kind: "unimplemented-widget", widget: ex("Unimplemented") }]);
  });

  test("picks an implemented, accepted pinned widget over every score", async () => {
    const { widget, kinds } = await run("; shui:editor ex:Picky", factory.literal("text"));
    expect(widget).toBe(ex("Picky").value);
    expect(kinds).toEqual([]);
  });

  test("falls back to scoring, and reports, when the pinned widget isn't accepted", async () => {
    const { widget, reports } = await run(
      "; shui:editor ex:Picky",
      factory.literal("5", factory.namedNode("http://www.w3.org/2001/XMLSchema#integer")),
    );
    expect(widget).toBe(ex("Implemented").value);
    expect(reports[0]).toMatchObject({
      kind: "pinned-widget-unavailable",
      reason: "not-accepted",
    });
  });

  test("falls back to scoring, and reports, when the pinned widget isn't implemented", async () => {
    const { widget, reports } = await run("; shui:editor ex:Unimplemented");
    expect(widget).toBe(ex("Implemented").value);
    expect(reports[0]).toMatchObject({
      kind: "pinned-widget-unavailable",
      reason: "not-implemented",
    });
  });

  test("ignores, and reports, more than one pinned widget", async () => {
    const { widget, kinds } = await run("; shui:editor ex:Picky, ex:Implemented");
    expect(widget).toBe(ex("Implemented").value);
    expect(kinds[0]).toBe("invalid-pinned-widget");
  });

  test("only reads the pin of its own mode", async () => {
    const { widget, kinds } = await run("; shui:viewer ex:Picky");
    expect(widget).toBe(ex("Implemented").value);
    expect(kinds).toEqual(["unimplemented-widget"]);
  });

  test("reports no-widget when nothing implemented matches", async () => {
    const reports: WidgetReport[] = [];
    const widget = await select({
      dataGraph: await parseRdf("", "text/turtle"),
      shapeNode: ex("shape"),
      shapesGraph: await parseRdf("", "text/turtle"),
      scoringGraph: await parseRdf(scoringTurtle, "text/turtle"),
      mode: "edit",
      isImplemented: () => false,
      report: (r) => reports.push(r),
    });
    expect(widget).toBeUndefined();
    expect(reports.map((r) => r.kind)).toEqual([
      "unimplemented-widget",
      "unimplemented-widget",
      "no-widget",
    ]);
  });
});
