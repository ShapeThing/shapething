import type { NamedNode } from "@rdfjs/types";
import { owl, sh, wellKnownPrefixes, type BCP47 } from "@shapething/shacl-renderer";
import { Suspense, use, type ReactNode } from "react";
import {
  graphPrefix,
  importsReach,
  type GraphDependency,
} from "../../data-model/graphDependencies.ts";
import { L10nProvider } from "../../l10n/L10nProvider.tsx";
import type { GraphEdge } from "./graphModel.ts";
import {
  fit,
  fonts,
  GraphView,
  HEADER,
  ICON,
  measure,
  PAD_X,
  type Box,
  type ViewNode,
} from "./GraphView.tsx";
import { layoutGraph } from "./layout.ts";

const MIN_WIDTH = 96;
const MAX_WIDTH = 260;

// Every line on its own, so it is clear which graphs it is between. More boxes side by side than in a
// sidebar: this one has the page.
const layoutOptions = {
  "elk.layered.mergeEdges": "false",
  "elk.layered.layering.coffmanGraham.layerBound": "6",
};

// What can be hidden: the kinds of lines, and the graphs from elsewhere.
export const dependencyParts = ["imports", "shapes", "uses", "uses-imported", "elsewhere"] as const;
export type DependencyPart = (typeof dependencyParts)[number];

export type DependencyGraphProps = {
  graphs: { file: NamedNode; iri: NamedNode; name: string; types: NamedNode[] }[];
  dependencies: GraphDependency[];
  // The prefixes the graphs declare; the well-known ones need not be among them.
  prefixes: Record<string, string>;
  hidden: DependencyPart[];
  // The name of the file the graph exports as.
  exportName: string;
  onOpen: (file: NamedNode) => void;
  // Most preferred first.
  languages: BCP47[];
  fallback?: ReactNode;
};

// The graphs of a dataset and what they depend on (graphDependencies), drawn with the graph view the
// sidebars use (GraphView): a box per graph, what it depends on above it. For a host that lists a
// dataset's graphs, outside the manager itself.
export function DependencyGraph({ languages, fallback, ...props }: DependencyGraphProps) {
  return (
    <Suspense fallback={fallback}>
      <L10nProvider languages={languages}>
        <Dependencies {...props} />
      </L10nProvider>
    </Suspense>
  );
}

function kindOf(types: NamedNode[]): Pick<ViewNode, "kind" | "alsoShape"> {
  const is = (type: NamedNode) => types.some((each) => each.equals(type));
  if (is(owl("Ontology"))) return { kind: "class", alsoShape: is(sh("ShapesGraph")) };
  if (is(sh("ShapesGraph"))) return { kind: "shape" };
  return { kind: is(sh("DataGraph")) ? "data" : "resource" };
}

function Dependencies({
  graphs,
  dependencies,
  prefixes,
  hidden,
  exportName,
  onOpen,
}: Omit<DependencyGraphProps, "languages" | "fallback">) {
  const font = fonts();

  const boxes = new Map<string, Box>();
  const add = (
    term: NamedNode,
    name: string,
    node: Omit<ViewNode, "term">,
    mark?: { label: string; title: string },
  ) => {
    const icon = node.alsoShape ? ICON + 6 : ICON;
    const markWidth = mark ? measure(mark.label, font.mark) + 10 : 0;
    const content = icon + measure(name, font.title) + markWidth + 6;
    const width = Math.round(Math.min(MAX_WIDTH, Math.max(content + 2 * PAD_X, MIN_WIDTH)));
    boxes.set(term.value, {
      key: term.value,
      node: { term, ...node },
      width,
      height: HEADER,
      title: fit(name, font.title, width - 2 * PAD_X - icon - markWidth),
      ...(mark && { mark: { ...mark, own: false } }),
      rows: [],
      more: 0,
      opened: false,
    });
  };
  const prefixOf = (iri: NamedNode) => graphPrefix(iri, prefixes, wellKnownPrefixes);
  // With the prefix of its namespace after its name, as a term's box in the sidebar's graph has it.
  for (const { file, iri, name, types } of graphs) {
    const own = prefixOf(iri);
    const mark = own && { label: own.prefix, title: own.namespace };
    add(file, name, { ...kindOf(types), movable: false }, mark);
  }
  // Imported from elsewhere, named by its prefix or else its IRI: there is no graph here to open.
  for (const { to } of dependencies) {
    if (boxes.has(to.value)) continue;
    const short = to.value.replace(/^https?:\/\//, "").replace(/[#/]$/, "");
    add(to, prefixOf(to)?.prefix ?? (short || to.value), {
      kind: "resource",
      imported: true,
      inert: true,
      movable: false,
    });
  }

  // Laid out with everything, so what shows keeps its place whatever is hidden.
  const byEdge = new Map<string, GraphDependency>();
  const edges = dependencies.map((dependency): GraphEdge => {
    const [from, to] = [dependency.from.value, dependency.to.value];
    const key = `${from} ${to}`;
    byEdge.set(key, dependency);
    // What is declared decides the layers (layout.ts).
    const kind = dependency.imports || dependency.shapes ? "imports" : "uses";
    return { key, from, to, kind, forward: [], backward: [] };
  });

  const shows = (part: DependencyPart) => !hidden.includes(part);
  // What a graph refers to in one that comes with its imports says less than a missing import does.
  const reaches = importsReach(dependencies);
  // Undefined for a line that is hidden. One that both imports and links shapes and data is still
  // there while either shows.
  const kindOfLine = ({
    from,
    to,
    imports,
    shapes,
  }: GraphDependency): GraphEdge["kind"] | undefined => {
    const elsewhere = boxes.get(to.value)!.node.imported;
    if (imports && shows("imports")) {
      if (!elsewhere) return "imports";
      return shows("elsewhere") ? "importsElsewhere" : undefined;
    }
    if (shapes && shows("shapes")) return "shapesLink";
    if (imports || shapes) return undefined;
    if (reaches(from, to)) return shows("uses-imported") ? "usesImported" : undefined;
    return shows("uses") ? "uses" : undefined;
  };
  const shownEdges = edges.flatMap((edge) => {
    const kind = kindOfLine(byEdge.get(edge.key)!);
    return kind ? [{ ...edge, kind }] : [];
  });
  // A graph from elsewhere is only there for the lines to it.
  const linked = new Set(shownEdges.map(({ to }) => to));
  const shownBoxes = new Map(
    [...boxes].filter(([key, { node }]) => !node.imported || linked.has(key)),
  );

  const layout = use(layoutGraph([...boxes.values()], edges, new Map(), layoutOptions));
  return (
    <GraphView
      baseLayout={layout}
      saved={new Map()}
      onMove={() => {}}
      boxes={shownBoxes}
      edges={shownEdges}
      labels={new Map()}
      onToggleOpened={() => {}}
      onOpen={(node) => onOpen(node.term as NamedNode)}
      exportName={exportName}
    />
  );
}
