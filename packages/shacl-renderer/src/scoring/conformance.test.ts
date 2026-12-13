import { expect, test } from "vite-plus/test";
import fs from "node:fs";
import path from "node:path";
import { factory } from "@/helpers/factory.ts";
import { shui } from "@/helpers/namespaces.ts";
import { parseRdf } from "@/helpers/rdf.ts";
import { score } from "@/scoring/score.ts";

// Runs the language-neutral cases in ./conformance (see its README): every implementation of the
// SHACL UI score function should return exactly the expected results for them.

type Case = {
  description: string;
  shapeNode: string;
  focusNode?: { iri: string } | { literal: string; datatype?: string; language?: string };
  expected: [string, string, string][] | "error";
};

const root = path.join(__dirname, "conformance");
const cases = fs
  .readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

const read = (name: string, file: string) =>
  parseRdf(fs.readFileSync(path.join(root, name, file), "utf8"), "text/turtle");

for (const name of cases) {
  const spec: Case = JSON.parse(fs.readFileSync(path.join(root, name, "case.json"), "utf8"));
  test(`conformance ${name}: ${spec.description}`, async () => {
    const [scoringGraph, shapesGraph, dataGraph] = await Promise.all(
      ["scoring.ttl", "shapes.ttl", "data.ttl"].map((file) => read(name, file)),
    );
    const focus = spec.focusNode;
    const focusNode = !focus
      ? undefined
      : "iri" in focus
        ? factory.namedNode(focus.iri)
        : factory.literal(
            focus.literal,
            focus.language ?? (focus.datatype ? factory.namedNode(focus.datatype) : undefined),
          );
    const run = score({
      focusNode,
      dataGraph,
      shapeNode: factory.namedNode(spec.shapeNode),
      shapesGraph,
      scoringGraph,
    });

    if (spec.expected === "error") {
      await expect(run).rejects.toThrow();
      return;
    }
    const results = (await run).map(({ widget, widgetScore }) => [
      widget.value,
      widgetScore.value,
      scoringGraph.getQuads(widgetScore, shui("score"))[0].object.value,
    ]);
    expect(results).toEqual(spec.expected);
  });
}
