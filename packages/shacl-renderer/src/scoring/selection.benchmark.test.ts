// TEMPORARY benchmark: widget selection with the scoring system vs. pinned widgets.
// Run (add BENCH_WIDGETS=shui for the shui widgets only): NODE_OPTIONS="--expose-gc --max-semi-space-size=2048" npx vp test --project unit src/scoring/selection.benchmark.test.ts
import { test } from "vite-plus/test";
import { GCProfiler } from "node:v8";
import type { NamedNode, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
// @ts-expect-error untyped internals, instrumented below
import Shape from "shacl-engine/lib/Shape.js";
// @ts-expect-error untyped internals, instrumented below
import ShapeValidator from "shacl-engine/lib/validation/ShapeValidator.js";
import { parseRdf } from "@/helpers/rdf.ts";
import { factory } from "@/helpers/factory.ts";
import { rdf, shui } from "@/helpers/namespaces.ts";
import { getCombinedScoringGraph, defaultWidgets, getWidgetComponent } from "@/widgets/registry.ts";
import { scoringGraphFor, splitScoringGraph } from "@/scoring/split.ts";
import { select, score } from "@/scoring/score.ts";
import { acceptMatchers, orderedWidgetScores, scoringValueKey } from "@/scoring/helpers.ts";
import { validate } from "@/validation/validate.ts";
import { validateMatchers } from "@/scoring/validateMatchers.ts";
import { precomputeScoring } from "@/scoring/precompute.ts";
import { applyPrecomputedScoring } from "@/scoring/precomputed.ts";
import { pinPredicateFor, type WidgetMode } from "@/widgets/lookup.ts";
import type { Widgets } from "@/widgets/types.ts";

// ---------------------------------------------------------------- instrumentation
const counts = { shapeValidations: 0, constraintEvaluations: 0, patternMatches: 0 };
const reset = () =>
  Object.assign(counts, { shapeValidations: 0, constraintEvaluations: 0, patternMatches: 0 });

const origValidateNode = Shape.prototype.validateNode;
Shape.prototype.validateNode = function (...args: unknown[]) {
  counts.shapeValidations++;
  return origValidateNode.apply(this, args);
};

const wrappedCompiled = new WeakMap<object, unknown[]>();
const compiledDescriptor = Object.getOwnPropertyDescriptor(ShapeValidator.prototype, "compiled")!;
Object.defineProperty(ShapeValidator.prototype, "compiled", {
  get() {
    let wrapped = wrappedCompiled.get(this);
    if (!wrapped) {
      const original = compiledDescriptor.get!.call(this) as Record<string, Function>[];
      wrapped = original.map((validation) => {
        const out: Record<string, Function> = {};
        for (const key of ["node", "nodes", "value", "values"]) {
          const fn = validation[key];
          if (fn) {
            out[key] = (...args: unknown[]) => {
              counts.constraintEvaluations++;
              return fn(...args);
            };
          }
        }
        return out;
      });
      wrappedCompiled.set(this, wrapped);
    }
    return wrapped;
  },
});

let depth = 0;
for (const method of ["getQuads", "countQuads", "match"] as const) {
  const original = (RdfStore.prototype as any)[method];
  (RdfStore.prototype as any)[method] = function (...args: unknown[]) {
    if (depth === 0) counts.patternMatches++;
    depth++;
    try {
      return original.apply(this, args);
    } finally {
      depth--;
    }
  };
}
const originalRead = RdfStore.prototype.readQuads;
RdfStore.prototype.readQuads = function* (
  this: RdfStore,
  ...args: Parameters<typeof originalRead>
) {
  const outer = depth === 0;
  if (outer) counts.patternMatches++;
  // a generator body runs lazily; count it once at creation, not its inner calls
  yield* originalRead.apply(this, args);
} as typeof originalRead;

const gc = (globalThis as { gc?: () => void }).gc;

// ---------------------------------------------------------------- data
const PREFIXES = `
@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix shui: <http://www.w3.org/ns/shacl-ui/> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix ex: <http://example.org/> .
@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
`;

const PROPERTIES: {
  name: string;
  constraint: string;
  value: (i: number, run: number) => string;
}[] = [
  {
    name: "title",
    constraint: "sh:datatype rdf:langString",
    value: (i, r) => `"Title ${r}-${i}"@en`,
  },
  {
    name: "subtitle",
    constraint: "sh:datatype rdf:langString",
    value: (i, r) => `"Ondertitel ${r}-${i}"@nl`,
  },
  { name: "isbn", constraint: "sh:datatype xsd:string", value: (i, r) => `"978-${r}-${i}"` },
  {
    name: "summary",
    constraint: "sh:datatype xsd:string",
    value: (i, r) => `"A summary of book ${r}-${i}"`,
  },
  {
    name: "published",
    constraint: "sh:datatype xsd:date",
    value: (i) => `"20${10 + i}-01-0${1 + (i % 9)}"^^xsd:date`,
  },
  { name: "pages", constraint: "sh:datatype xsd:integer", value: (i, r) => `${100 + i + r}` },
  {
    name: "available",
    constraint: "sh:datatype xsd:boolean",
    value: (i) => (i % 2 ? "true" : "false"),
  },
  {
    name: "homepage",
    constraint: "sh:nodeKind sh:IRI",
    value: (i, r) => `<http://example.org/site/${r}/${i}>`,
  },
  { name: "author", constraint: "sh:nodeKind sh:IRI", value: (i, r) => `ex:person-${r}-${i}` },
  {
    name: "publisher",
    constraint: "sh:nodeKind sh:BlankNode",
    value: (i, r) => `[ ex:name "Publisher ${r}-${i}" ]`,
  },
];
const BOOKS = 10;

function shapesTtl(pins?: Record<string, { editor?: string; viewer?: string }>) {
  return (
    PREFIXES +
    `ex:BookShape a sh:NodeShape ; sh:targetClass ex:Book ;\n` +
    PROPERTIES.map(({ name }) => {
      return `  sh:property ex:${name}Shape`;
    }).join(" ;\n") +
    " .\n" +
    PROPERTIES.map(({ name, constraint }) => {
      const pin = pins?.[name];
      const pinTtl = pin
        ? `${pin.editor ? `shui:editor <${pin.editor}> ;` : ""} ${pin.viewer ? `shui:viewer <${pin.viewer}> ;` : ""}`
        : "";
      return `ex:${name}Shape a sh:PropertyShape ; sh:path ex:${name} ; ${constraint} ; ${pinTtl} .`;
    }).join("\n")
  );
}

function dataTtl(run: number) {
  let ttl = PREFIXES;
  for (let i = 0; i < BOOKS; i++) {
    ttl += `ex:book-${run}-${i} a ex:Book ;\n`;
    ttl += PROPERTIES.map(({ name, value }) => `  ex:${name} ${value(i, run)}`).join(" ;\n");
    ttl += " .\n";
    ttl += `ex:person-${run}-${i} ex:name "Author ${i}" .\n`;
  }
  return ttl;
}

type ValueNode = { property: string; shapeNode: NamedNode; value: Term };
function valueNodes(dataGraph: RdfStore): ValueNode[] {
  const out: ValueNode[] = [];
  for (const { subject } of dataGraph.getQuads(null, rdf("type"), null)) {
    for (const { name } of PROPERTIES) {
      for (const quad of dataGraph.getQuads(
        subject,
        factory.namedNode(`http://example.org/${name}`),
      )) {
        out.push({
          property: name,
          shapeNode: factory.namedNode(`http://example.org/${name}Shape`),
          value: quad.object,
        });
      }
    }
  }
  return out;
}

function clone(store: RdfStore): RdfStore {
  const copy = RdfStore.createDefault();
  for (const quad of store.readQuads()) copy.addQuad(quad);
  return copy;
}

// ---------------------------------------------------------------- measurement
type Result = {
  shapeValidations: number;
  constraintEvaluations: number;
  patternMatches: number;
  ms: number;
  allocatedMB: number;
  retainedMB: number;
  gcDuringRun: number;
};

async function measure(
  setup: () => Promise<unknown> | unknown,
  run: (ctx: any) => Promise<unknown>,
  repeats: number,
): Promise<Result> {
  const times: number[] = [];
  const allocs: number[] = [];
  const retained: number[] = [];
  let first: typeof counts | undefined;
  let gcs = 0;
  for (let r = 0; r < repeats; r++) {
    const ctx = await setup();
    gc?.();
    gc?.();
    const before = process.memoryUsage().heapUsed;
    reset();
    const profiler = new GCProfiler();
    profiler.start();
    const t0 = performance.now();
    const keep = await run(ctx);
    const t1 = performance.now();
    const afterRun = process.memoryUsage().heapUsed;
    const stats = profiler.stop()?.statistics ?? [];
    const snapshot = { ...counts };
    gcs += stats.length;
    // what the GCs during the run freed was allocated during the run too
    const freed = stats.reduce(
      (sum: number, s: any) =>
        sum + s.beforeGC.heapStatistics.usedHeapSize - s.afterGC.heapStatistics.usedHeapSize,
      0,
    );
    gc?.();
    gc?.();
    const afterGc = process.memoryUsage().heapUsed;
    void keep;
    void ctx;
    first ??= snapshot;
    times.push(t1 - t0);
    allocs.push(afterRun - before + freed);
    retained.push(afterGc - before);
  }
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  return {
    ...first!,
    ms: median(times),
    allocatedMB: median(allocs) / 1e6,
    retainedMB: median(retained) / 1e6,
    gcDuringRun: gcs,
  };
}

// The scoring system as the spec writes it: every shui:WidgetScore's matcher validated per value
// node with no cache, plus the accept matchers of every matching widget. Reuses the compiled
// engine (one ShaclEngine per scoring graph), like any sane implementation would.
async function scoreAsWritten(
  focusNode: Term,
  dataGraph: RdfStore,
  shapeNode: Term,
  shapesGraph: RdfStore,
  scoringGraph: RdfStore,
  // With this, stop at the first matching, accepted widget it accepts (widget selection's early
  // return); without it, rank every widget score (the full score function).
  firstOnly?: (widget: NamedNode) => boolean,
) {
  const matches = async (dataShapes: Term[], shapeShapes: Term[]) => {
    for (const s of shapeShapes) {
      if (
        !(await validate({
          focusNode: shapeNode,
          targetGraph: shapesGraph,
          shapeNode: s,
          shapesGraph: scoringGraph,
        }))
      )
        return false;
    }
    for (const s of dataShapes) {
      if (
        !(await validate({
          focusNode,
          targetGraph: dataGraph,
          shapeNode: s,
          shapesGraph: scoringGraph,
        }))
      )
        return false;
    }
    return true;
  };
  const results: Term[] = [];
  for (const entry of orderedWidgetScores(scoringGraph)) {
    if (!(await matches(entry.dataGraphShapes, entry.shapesGraphShapes))) continue;
    let accepted = true;
    for (const m of acceptMatchers(scoringGraph, entry.widget)) {
      if (!(await matches(m.dataGraphShapes, m.shapesGraphShapes))) accepted = false;
    }
    if (accepted) {
      results.push(entry.widget);
      if (firstOnly?.(entry.widget)) return results;
    }
  }
  return results;
}

// BENCH_WIDGETS=shui limits the widget set to the shui-namespaced editors and viewers (no st:
// widgets, no facets); otherwise the bundled default set.
const SHUI = "http://www.w3.org/ns/shacl-ui/";
const onlyShui = <T extends { widget: NamedNode }>(entries: Record<string, T>) =>
  Object.fromEntries(Object.entries(entries).filter(([, e]) => e.widget.value.startsWith(SHUI)));
const widgets: Widgets =
  process.env.BENCH_WIDGETS === "shui"
    ? {
        ...defaultWidgets,
        editors: onlyShui(defaultWidgets.editors),
        viewers: onlyShui(defaultWidgets.viewers),
        facets: {},
      }
    : defaultWidgets;

const MODES: WidgetMode[] = ["edit", "view"];
const isImplementedFor = (mode: WidgetMode) => (w: NamedNode) =>
  getWidgetComponent(mode, w, widgets) !== undefined;
const silent = () => {};

test("widget selection benchmark", { timeout: 600_000 }, async () => {
  const combined = await getCombinedScoringGraph(widgets);
  const scoringGraphs = Object.fromEntries(
    MODES.map((m) => [m, scoringGraphFor(combined, widgets, m)]),
  ) as Record<WidgetMode, RdfStore>;
  const shapesGraph = await parseRdf(shapesTtl(), "text/turtle");
  const dataGraphs = await Promise.all(
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => parseRdf(dataTtl(r), "text/turtle")),
  );

  const lines: string[] = [];
  const log = (s = "") => lines.push(s);

  // The very first validateMatchers in this process: also compiles the matcher validation shapes
  // (matcherShapes.ttl), which a page does once.
  const firstEver: string[] = [];
  for (const m of MODES) {
    // A copy: the bundled graph is already marked as validated by the build (see precomputed.ts).
    const graph = clone(scoringGraphs[m]);
    const t0 = performance.now();
    await validateMatchers(graph);
    firstEver.push(`${m} ${(performance.now() - t0).toFixed(2)} ms`);
  }

  log(
    `node ${process.version}, gc exposed: ${!!gc}, widgets: ${process.env.BENCH_WIDGETS ?? "default"}`,
  );
  for (const m of MODES) {
    const g = scoringGraphs[m];
    log(
      `scoring graph ${m}: ${g.size} triples, ${g.getQuads(null, rdf("type"), shui("WidgetScore")).length} shui:WidgetScore, ` +
        `${g.getQuads(null, rdf("type"), shui("WidgetAcceptMatcher")).length} shui:WidgetAcceptMatcher, ` +
        `${new Set(g.getQuads(null, shui("widget")).map((q) => q.object.value)).size} widgets`,
    );
  }
  log(`combined scoring graph: ${combined.size} triples`);
  log(
    `first validateMatchers in the process (incl. compiling matcherShapes.ttl): ${firstEver.join(", ")}`,
  );
  log(
    `data: ${dataGraphs[0].size} triples, ${valueNodes(dataGraphs[0]).length} value nodes, ${PROPERTIES.length} property shapes`,
  );

  // The widgets scoring picks: pinning those means every pin is accepted.
  const chosen: Record<string, { editor?: string; viewer?: string }> = {};
  for (const m of MODES) {
    for (const { property, shapeNode, value } of valueNodes(dataGraphs[0])) {
      if (chosen[property]?.[m === "edit" ? "editor" : "viewer"]) continue;
      const w = await select({
        focusNode: value,
        dataGraph: dataGraphs[0],
        shapeNode,
        shapesGraph,
        scoringGraph: scoringGraphs[m],
        mode: m,
        isImplemented: isImplementedFor(m),
        report: silent,
      });
      (chosen[property] ??= {})[m === "edit" ? "editor" : "viewer"] = w?.value;
    }
  }
  log("");
  log("selected widgets (also used as pins):");
  for (const [p, w] of Object.entries(chosen))
    log(`  ${p}: editor ${w.editor?.split(/[/#]/).pop()}, viewer ${w.viewer?.split(/[/#]/).pop()}`);
  const pinnedShapesGraph = await parseRdf(shapesTtl(chosen), "text/turtle");

  const REPEATS = 7;
  let run = 1;
  const freshData = () => dataGraphs[run++ % dataGraphs.length];
  const freshScoring = () =>
    Object.fromEntries(MODES.map((m) => [m, clone(scoringGraphs[m])])) as Record<
      WidgetMode,
      RdfStore
    >;

  // The build-time results (scoring/precompute.ts) for this widget set - for the bundled set they
  // are exactly what virtual:precomputed-scoring holds. Applied to a new copy each time, the way
  // the registry applies them to the bundled graph: the split is preprocessing, not timed here.
  const precomputed = await precomputeScoring(clone(combined), widgets);
  const freshPrecomputed = () => {
    const copy = clone(combined);
    applyPrecomputedScoring(copy, widgets, precomputed);
    return Object.fromEntries(MODES.map((m) => [m, scoringGraphFor(copy, widgets, m)])) as Record<
      WidgetMode,
      RdfStore
    >;
  };

  const results: Record<string, Result> = {};

  // 1. As written in the spec, all 100 values x 2 modes, compiled engine reused, no result caching.
  //    Warm the engines once so compilation isn't in it.
  {
    const graphs = freshScoring();
    for (const m of MODES) {
      const d = dataGraphs[0];
      for (const v of valueNodes(d))
        await scoreAsWritten(v.value, d, v.shapeNode, shapesGraph, graphs[m]);
    }
    results["scoring, as written (no caches, compiled engine)"] = await measure(
      () => ({ d: freshData() }),
      async ({ d }) => {
        for (const m of MODES)
          for (const v of valueNodes(d))
            await scoreAsWritten(v.value, d, v.shapeNode, shapesGraph, graphs[m]);
      },
      REPEATS,
    );
  }

  // 1b. The same without caches, but with selection's early return: stop at the first matching,
  //     accepted, implemented widget.
  {
    const graphs = freshScoring();
    for (const m of MODES) {
      const d = dataGraphs[0];
      for (const v of valueNodes(d))
        await scoreAsWritten(v.value, d, v.shapeNode, shapesGraph, graphs[m], isImplementedFor(m));
    }
    results["scoring, as written + early return (no caches)"] = await measure(
      () => ({ d: freshData() }),
      async ({ d }) => {
        for (const m of MODES)
          for (const v of valueNodes(d))
            await scoreAsWritten(
              v.value,
              d,
              v.shapeNode,
              shapesGraph,
              graphs[m],
              isImplementedFor(m),
            );
      },
      REPEATS,
    );
  }

  // 2. This implementation's score() (full ranking) per value node, cold: a new scoring graph
  //    store and a new shapes graph store, so validateMatchers, engine compile and every cache
  //    start empty - the shape side's results are cached per shapes graph.
  results["score() per value, cold (new scoring graph)"] = await measure(
    () => ({ d: freshData(), graphs: freshScoring(), sg: clone(shapesGraph) }),
    async ({ d, graphs, sg }) => {
      for (const m of MODES)
        for (const v of valueNodes(d))
          await score({
            focusNode: v.value,
            dataGraph: d,
            shapeNode: v.shapeNode,
            shapesGraph: sg,
            scoringGraph: graphs[m],
          });
    },
    REPEATS,
  );

  // 3. select() per value node, cold.
  results["select() per value, cold"] = await measure(
    () => ({ d: freshData(), graphs: freshScoring(), sg: clone(shapesGraph) }),
    async ({ d, graphs, sg }) => {
      for (const m of MODES)
        for (const v of valueNodes(d))
          await select({
            focusNode: v.value,
            dataGraph: d,
            shapeNode: v.shapeNode,
            shapesGraph: sg,
            scoringGraph: graphs[m],
            mode: m,
            isImplemented: isImplementedFor(m),
            report: silent,
          });
    },
    REPEATS,
  );

  // 4. As the renderer calls it: one select() per (mode, property shape, scoringValueKey) - the
  //    react-query key - cold and warm (second resource, same scoring graph).
  const asRenderer = async ({
    d,
    graphs,
    sg,
  }: {
    d: RdfStore;
    graphs: Record<WidgetMode, RdfStore>;
    sg: RdfStore;
  }) => {
    const seen = new Set<string>();
    for (const m of MODES)
      for (const v of valueNodes(d)) {
        const key = `${m}|${v.shapeNode.value}|${scoringValueKey(v.value, graphs[m], d)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        await select({
          focusNode: v.value,
          dataGraph: d,
          shapeNode: v.shapeNode,
          shapesGraph: sg,
          scoringGraph: graphs[m],
          mode: m,
          isImplemented: isImplementedFor(m),
          report: silent,
        });
      }
    return seen.size;
  };
  results["renderer: select() per query key, cold"] = await measure(
    () => ({ d: freshData(), graphs: freshScoring(), sg: clone(shapesGraph) }),
    asRenderer,
    REPEATS,
  );
  {
    const graphs = freshScoring();
    await asRenderer({ d: dataGraphs[0], graphs, sg: shapesGraph });
    results["renderer: select() per query key, warm"] = await measure(
      () => ({ d: freshData(), graphs, sg: shapesGraph }),
      asRenderer,
      REPEATS,
    );
  }

  // 5. Pinned: select() with shui:editor / shui:viewer (runs the accept function), per value.
  results["pinned select() per value (accept), cold"] = await measure(
    () => ({ d: freshData(), graphs: freshScoring(), sg: clone(pinnedShapesGraph) }),
    async ({ d, graphs, sg }) => {
      for (const m of MODES)
        for (const v of valueNodes(d))
          await select({
            focusNode: v.value,
            dataGraph: d,
            shapeNode: v.shapeNode,
            shapesGraph: sg,
            scoringGraph: graphs[m],
            mode: m,
            isImplemented: isImplementedFor(m),
            report: silent,
          });
    },
    REPEATS,
  );
  {
    const graphs = freshScoring();
    await asRenderer({ d: dataGraphs[0], graphs, sg: pinnedShapesGraph });
    results["renderer: pinned select() per query key, warm"] = await measure(
      () => ({ d: freshData(), graphs, sg: pinnedShapesGraph }),
      asRenderer,
      REPEATS,
    );
  }

  // 5b. With the build-time results applied: matchers not validated at runtime, value side seeded.
  results["precomputed: renderer select() per query key, cold"] = await measure(
    () => ({ d: freshData(), graphs: freshPrecomputed(), sg: clone(shapesGraph) }),
    asRenderer,
    REPEATS,
  );
  {
    const graphs = freshPrecomputed();
    await asRenderer({ d: dataGraphs[0], graphs, sg: shapesGraph });
    results["precomputed: renderer select() per query key, warm"] = await measure(
      () => ({ d: freshData(), graphs, sg: shapesGraph }),
      asRenderer,
      REPEATS,
    );
  }
  results["precomputed: pinned select() per value (accept), cold"] = await measure(
    () => ({ d: freshData(), graphs: freshPrecomputed(), sg: clone(pinnedShapesGraph) }),
    async ({ d, graphs, sg }) => {
      for (const m of MODES)
        for (const v of valueNodes(d))
          await select({
            focusNode: v.value,
            dataGraph: d,
            shapeNode: v.shapeNode,
            shapesGraph: sg,
            scoringGraph: graphs[m],
            mode: m,
            isImplemented: isImplementedFor(m),
            report: silent,
          });
    },
    REPEATS,
  );

  // 6. Pinned only: read shui:editor / shui:viewer, no SHACL engine.
  results["pinned only: property lookup"] = await measure(
    () => ({}),
    async () => {
      const out: Term[] = [];
      for (const m of MODES)
        for (const { name } of PROPERTIES)
          out.push(
            pinnedShapesGraph.getQuads(
              factory.namedNode(`http://example.org/${name}Shape`),
              pinPredicateFor(m),
            )[0].object,
          );
      return out;
    },
    REPEATS,
  );

  log("");
  log(
    "scenario | shape validations | constraint evaluations | triple pattern matches | time (median ms) | allocated MB | retained MB | GCs during runs",
  );
  for (const [name, r] of Object.entries(results)) {
    log(
      `${name} | ${r.shapeValidations} | ${r.constraintEvaluations} | ${r.patternMatches} | ${r.ms.toFixed(3)} | ${r.allocatedMB.toFixed(2)} | ${r.retainedMB.toFixed(2)} | ${r.gcDuringRun}`,
    );
  }

  // The per-mode split of the combined scoring graph (scoring/split.ts), on a new store so its
  // cache misses. Done once per scoring graph in preprocessing, never per value.
  {
    const times: number[] = [];
    for (let r = 0; r < 15; r++) {
      const copy = clone(combined);
      const t0 = performance.now();
      splitScoringGraph(copy, widgets);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    log("");
    log(
      `split of the combined scoring graph (${combined.size} triples): median ${times[7].toFixed(2)} ms, min ${times[0].toFixed(2)} ms, max ${times[14].toFixed(2)} ms`,
    );

    // What would remain at runtime if the split were done at build time: building the per-mode
    // stores from already split quads.
    const splitQuads = MODES.map((m) => [...scoringGraphs[m].readQuads()]);
    const viewOrFacet = splitScoringGraph(combined, widgets).graphs.facet;
    splitQuads.push([...viewOrFacet.readQuads()]);
    const buildTimes: number[] = [];
    for (let r = 0; r < 15; r++) {
      const t0 = performance.now();
      for (const quads of splitQuads) {
        const store = RdfStore.createDefault();
        for (const quad of quads) store.addQuad(quad);
      }
      buildTimes.push(performance.now() - t0);
    }
    buildTimes.sort((a, b) => a - b);
    log(
      `building the 3 per-mode stores from pre-split quads (${splitQuads.map((q) => q.length).join(" + ")} quads): median ${buildTimes[7].toFixed(2)} ms, min ${buildTimes[0].toFixed(2)} ms`,
    );
  }

  // The fixed cost of a new scoring graph, split up: validateMatchers (matcher shapes already
  // compiled), then the first select() (compiles the scoring graph's shapes on use), then a next one.
  {
    const rows: number[][] = [];
    const d = dataGraphs[0];
    const vs = valueNodes(d);
    for (let r = 0; r < 9; r++) {
      const graphs = freshScoring();
      const t0 = performance.now();
      for (const m of MODES) await validateMatchers(graphs[m]);
      const t1 = performance.now();
      for (const m of MODES)
        await select({
          focusNode: vs[0].value,
          dataGraph: d,
          shapeNode: vs[0].shapeNode,
          shapesGraph,
          scoringGraph: graphs[m],
          mode: m,
          isImplemented: isImplementedFor(m),
          report: silent,
        });
      const t2 = performance.now();
      for (const m of MODES)
        await select({
          focusNode: vs[1].value,
          dataGraph: d,
          shapeNode: vs[0].shapeNode,
          shapesGraph,
          scoringGraph: graphs[m],
          mode: m,
          isImplemented: isImplementedFor(m),
          report: silent,
        });
      const t3 = performance.now();
      rows.push([t1 - t0, t2 - t1, t3 - t2]);
    }
    const med = (i: number) =>
      rows
        .map((r) => r[i])
        .sort((a, b) => a - b)[4]
        .toFixed(2);
    log(
      `fixed cost of a new scoring graph (both modes, median of 9): validateMatchers ${med(0)} ms, first select() incl. compiling ${med(1)} ms, next select() ${med(2)} ms`,
    );
  }

  // Fixed cost of a scoring graph: validateMatchers + engine compile, timed on its own.
  {
    const graphs = freshScoring();
    const d = dataGraphs[0];
    const v = valueNodes(d)[0];
    reset();
    const t0 = performance.now();
    for (const m of MODES)
      await select({
        focusNode: v.value,
        dataGraph: d,
        shapeNode: v.shapeNode,
        shapesGraph,
        scoringGraph: graphs[m],
        mode: m,
        isImplemented: isImplementedFor(m),
        report: silent,
      });
    const cold = performance.now() - t0;
    const t1 = performance.now();
    for (const m of MODES)
      await select({
        focusNode: valueNodes(d)[1].value,
        dataGraph: d,
        shapeNode: v.shapeNode,
        shapesGraph,
        scoringGraph: graphs[m],
        mode: m,
        isImplemented: isImplementedFor(m),
        report: silent,
      });
    log("");
    log(
      `first select() on a new scoring graph (both modes): ${cold.toFixed(1)} ms; next one: ${(performance.now() - t1).toFixed(2)} ms`,
    );
  }

  if (process.env.BENCH_OUT) {
    (await import("node:fs")).writeFileSync(process.env.BENCH_OUT, lines.join("\n") + "\n");
  } else {
    console.log(lines.join("\n"));
  }
});
