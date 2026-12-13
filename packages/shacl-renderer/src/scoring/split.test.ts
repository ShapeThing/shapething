import { expect, test } from "vite-plus/test";
import { parseRdf } from "@/helpers/rdf.ts";
import { ex, rdf, sh, shui } from "@/helpers/namespaces.ts";
import { splitScoringGraph } from "@/scoring/split.ts";
import { NO_WIDGETS } from "@/widgets/lookup.ts";
import type { WidgetComponent, Widgets } from "@/widgets/types.ts";

const turtle = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
  @prefix st: <http://shapething.com/> .
  @prefix ex: <http://example.org/> .

  ex:anyShape a sh:NodeShape .

  ex:Editor a shui:Editor .
  ex:Viewer a shui:Viewer .
  ex:Facet a st:Facet .
  ex:Both a shui:Editor, shui:Viewer .

  ex:editorScore a shui:WidgetScore ; shui:widget ex:Editor ; shui:score 1 ; shui:shapesGraphShape ex:anyShape .
  ex:editorAccept a shui:WidgetAcceptMatcher ; shui:widget ex:Editor ; shui:shapesGraphShape ex:anyShape .
  ex:viewerScore a shui:WidgetScore ; shui:widget ex:Viewer ; shui:score 1 .
  ex:facetScore a shui:WidgetScore ; shui:widget ex:Facet ; shui:score 1 .
  ex:bothScore a shui:WidgetScore ; shui:widget ex:Both ; shui:score 1 .
  ex:registeredScore a shui:WidgetScore ; shui:widget ex:Registered ; shui:score 1 .
  ex:untypedScore a shui:WidgetScore ; shui:widget ex:Untyped ; shui:score 1 .
  ex:malformedScore a shui:WidgetScore ; shui:score 1 .
`;

// ex:Registered has no type in the graph, only a place in the widget set's viewers.
const widgets: Widgets = {
  ...NO_WIDGETS,
  viewers: {
    Registered: {
      widget: ex("Registered"),
      Component: (() => null) as unknown as WidgetComponent,
    },
  },
};

const matchersIn = (graph: ReturnType<typeof splitScoringGraph>["graphs"]["edit"]) =>
  [shui("WidgetScore"), shui("WidgetAcceptMatcher")]
    .flatMap((type) => graph.getQuads(null, rdf("type"), type))
    .map(({ subject }) => subject.value.replace("http://example.org/", ""))
    .sort();

test("splits a scoring graph into one per mode, by widget type or widget set category", async () => {
  const { graphs, untyped } = splitScoringGraph(await parseRdf(turtle, "text/turtle"), widgets);

  expect(matchersIn(graphs.edit)).toEqual([
    "bothScore",
    "editorAccept",
    "editorScore",
    "malformedScore",
  ]);
  expect(matchersIn(graphs.view)).toEqual([
    "bothScore",
    "malformedScore",
    "registeredScore",
    "viewerScore",
  ]);
  expect(matchersIn(graphs.facet)).toEqual(["facetScore", "malformedScore"]);

  // A matcher's own triples go along with it; everything else is shared.
  expect(graphs.edit.getQuads(ex("editorScore"), shui("shapesGraphShape"))).toHaveLength(1);
  expect(graphs.view.getQuads(ex("editorScore"))).toHaveLength(0);
  for (const graph of Object.values(graphs)) {
    expect(graph.getQuads(ex("anyShape"), rdf("type"), sh("NodeShape"))).toHaveLength(1);
  }

  expect(untyped.map(({ widget }) => widget.value)).toEqual([ex("Untyped").value]);
});

test("returns the same split stores for the same graph and widget set", async () => {
  const graph = await parseRdf(turtle, "text/turtle");
  expect(splitScoringGraph(graph, widgets).graphs.edit).toBe(
    splitScoringGraph(graph, widgets).graphs.edit,
  );
});
