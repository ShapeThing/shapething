import type { Quad, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { rdf, xsd } from "@/helpers/namespaces.ts";
import { decodeQuads, storeFromQuads, type EncodedQuads } from "@/helpers/quadTuples.ts";
import { termKey } from "@/helpers/termKey.ts";
import {
  matcherDataGraphShapes,
  shapeValueDependency,
  valueClasses,
  valueClassKey,
} from "@/scoring/helpers.ts";
import type { PrecomputedModeScoring, PrecomputedScoring } from "@/scoring/precomputed.ts";
import { MODES, scoringGraphFor } from "@/scoring/split.ts";
import { validateMatchers } from "@/scoring/validateMatchers.ts";
import { validate } from "@/validation/validate.ts";
import type { WidgetMode } from "@/widgets/lookup.ts";
import type { Widgets } from "@/widgets/types.ts";
import { categorySegment, folderName, widgetIri } from "@/widgets/widgetPaths.ts";
// Turtle parsed at build time (see build/ttlQuadsPlugin.ts).
import widgetScoringEncoded from "@/scoring/widget-scoring.ttl?quads";

// Runs at build time only (see build/precomputedScoringPlugin.ts) - never part of the bundle. Puts
// the bundled widgets' scoring graph together exactly as widgets/registry.ts does at runtime, then
// computes what scoring/precomputed.ts applies to it on a page.

/**
 * The bundled widgets' scoring graph - widget-scoring.ttl plus every editor's, viewer's and
 * facet's score.ttl, as registry.ts's getCombinedScoringGraph(defaultWidgets) builds it - with
 * the results for it, and the files it was built from (for the dev server to watch).
 */
export async function precomputeDefaultScoring(): Promise<{
  precomputed: PrecomputedScoring;
  files: string[];
}> {
  // Only the paths: a non-eager glob imports none of the widgets.
  const widgetPaths = Object.keys(
    import.meta.glob([
      "/src/widgets/implementations/*/editors/*/widget.tsx",
      "/src/widgets/implementations/*/viewers/*/widget.tsx",
      "/src/widgets/implementations/*/facets/*/widget.tsx",
    ]),
  );
  const scoreGraphs = import.meta.glob("/src/widgets/implementations/*/*/*/score.ttl", {
    eager: true,
    query: "?quads",
    import: "default",
  }) as Record<string, EncodedQuads>;

  // Just enough of a Widgets registry for splitScoringGraph, which reads each entry's widget IRI
  // and the category it is registered under.
  const widgets = { editors: {}, viewers: {}, groups: {}, facets: {} } as Widgets;
  const sources: Quad[][] = [decodeQuads(widgetScoringEncoded)];
  for (const path of widgetPaths) {
    const category = categorySegment(path) as "editors" | "viewers" | "facets";
    const encoded = scoreGraphs[path.replace(/widget\.tsx$/, "score.ttl")];
    const scoringGraph = encoded ? decodeQuads(encoded) : undefined;
    (widgets[category] as Record<string, unknown>)[folderName(path)] = {
      widget: widgetIri(path),
      scoringGraph,
    };
    if (scoringGraph) sources.push(scoringGraph);
  }

  return {
    precomputed: await precomputeScoring(storeFromQuads(...sources), widgets),
    files: [
      "src/scoring/widget-scoring.ttl",
      "src/scoring/matcherShapes.ttl",
      ...Object.keys(scoreGraphs).map((path) => path.slice(1)),
    ],
  };
}

/**
 * For every mode's split of `combined` (see scoring/split.ts): validates its matchers - rejecting
 * with a MalformedWidgetMatcherError for malformed ones - and computes the value-only results of
 * its data graph shapes.
 */
export async function precomputeScoring(
  combined: RdfStore,
  widgets: Widgets,
): Promise<PrecomputedScoring> {
  const modes = {} as Record<WidgetMode, PrecomputedModeScoring>;
  for (const mode of MODES) {
    const graph = scoringGraphFor(combined, widgets, mode);
    await validateMatchers(graph);
    modes[mode] = await precomputeValueClasses(graph);
  }
  return { size: combined.size, modes };
}

const SAMPLE = "urn:x-shacl-renderer-precompute:";

// Lexical forms to try for every datatype the shapes name: each lands in that datatype's
// well-formed or ill-formed class (or both, across them), which is all a kind-only shape sees.
const LEXICAL_FORMS = [
  "",
  "x",
  "Some text",
  "0",
  "1",
  "-1",
  "1.5",
  "1e3",
  "true",
  "false",
  "2020-01-01",
  "2020-01-01T12:00:00",
  "2020-01-01T12:00:00Z",
  "12:00:00",
  "2020",
  "2020-01",
  "--01",
  "--01-01",
  "---01",
  "P1D",
  "PT1H",
  "<p>x</p>",
  "POINT(1 2)",
  "http://example.org/",
];

// The datatypes a file name or link comes as - the only literals given sample values with each
// file extension, besides those of a datatype no shape names. Any other value class still works:
// without a precomputed result it is validated at runtime (and cached) - it is only rarer.
const FILE_DATATYPES = [xsd("string").value, xsd("anyURI").value];

/**
 * Sample values covering the value classes of `graph` (see valueClassKey): IRIs, blank nodes and
 * literals of every datatype its shapes name - and of two they don't. IRIs and file name literals
 * also come with each file extension its patterns list (lower case), and with one they don't.
 * Classes get several samples where they can, so a class that wrongly groups values with different
 * answers shows up as a conflict in precomputeValueClasses.
 */
function sampleValues(graph: RdfStore): Term[] {
  const { datatypes, extensions } = valueClasses(graph);
  const suffixes = ["", ".unlisted", ...[...extensions].map((extension) => `.${extension}`)];
  const unnamed = [`${SAMPLE}unnamedDatatype`, `${SAMPLE}otherDatatype`];
  const values: Term[] = [
    factory.blankNode("sample"),
    factory.blankNode("otherSample"),
    factory.blankNode("sample.unlisted"),
  ];
  for (const suffix of suffixes) {
    values.push(factory.namedNode(`${SAMPLE}value${suffix}`));
    values.push(factory.namedNode(`${SAMPLE}other/value${suffix}`));
  }
  for (const datatype of [...datatypes, ...unnamed]) {
    const fileNames =
      FILE_DATATYPES.includes(datatype) || unnamed.includes(datatype)
        ? suffixes.slice(1).map((suffix) => `file${suffix}`)
        : ["file.unlisted"];
    for (const lexical of [...LEXICAL_FORMS, ...fileNames]) {
      values.push(
        datatype === rdf("langString").value
          ? factory.literal(lexical, "en")
          : factory.literal(lexical, factory.namedNode(datatype)),
      );
    }
  }
  return values;
}

async function precomputeValueClasses(graph: RdfStore): Promise<PrecomputedModeScoring> {
  const shapes = [
    ...new Map(matcherDataGraphShapes(graph).map((shape) => [termKey(shape), shape])).values(),
  ].filter((shape) => {
    const dependency = shapeValueDependency(shape, graph);
    return dependency === "kind" || dependency === "extension";
  });
  const values = sampleValues(graph);

  // The sample values occur in this data graph, as the scoring's validation function requires of
  // an IRI or blank node (see helpers.ts's scoringValidate) - and an empty data graph would make
  // shacl-engine skip validation altogether.
  const dataGraph = RdfStore.createDefault();
  for (const value of values) {
    dataGraph.addQuad(
      factory.quad(
        factory.namedNode(`${SAMPLE}subject`),
        factory.namedNode(`${SAMPLE}predicate`),
        value as Quad["object"],
      ),
    );
  }

  const classIndexes = new Map<string, number>();
  const rows: string[][] = [];
  for (const shape of shapes) {
    const row: string[] = [];
    for (const value of values) {
      const valueClass = valueClassKey(value, shape, graph)!;
      let classIndex = classIndexes.get(valueClass);
      if (classIndex === undefined) classIndexes.set(valueClass, (classIndex = classIndexes.size));
      const conforms = await validate({
        focusNode: value,
        targetGraph: dataGraph,
        shapeNode: shape,
        shapesGraph: graph,
      });
      const result = conforms ? "1" : "0";
      if (row[classIndex] !== undefined && row[classIndex] !== result) {
        throw new Error(
          `Precomputing widget scoring: values of class ${valueClass} conform differently to ${termKey(shape)} - the value classes of scoring/helpers.ts's valueClassKey don't hold for it`,
        );
      }
      row[classIndex] = result;
    }
    rows.push(row);
  }

  const classes = [...classIndexes.keys()];
  return {
    size: graph.size,
    shapes: shapes.map(termKey),
    classes,
    results: rows.map((row) => classes.map((_, index) => row[index] ?? "-").join("")),
  };
}
