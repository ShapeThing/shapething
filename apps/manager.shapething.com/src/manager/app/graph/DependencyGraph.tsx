import { useLocalization } from "@fluent/react";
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
  LABEL_LINE,
  LABEL_PAD,
  measure,
  PAD_X,
  type Box,
  type EdgeLabel,
  type ViewNode,
} from "./GraphView.tsx";
import { layoutGraph } from "./layout.ts";

const MIN_WIDTH = 96;
const MAX_WIDTH = 260;

// Every line on its own, so it is clear which graphs it is between and which number is its. More
// boxes side by side than in a sidebar: this one has the page.
const layoutOptions = {
  "elk.layered.mergeEdges": "false",
  "elk.layered.layering.coffmanGraham.layerBound": "6",
};

export type DependencyGraphProps = {
  graphs: { file: NamedNode; iri: NamedNode; name: string; types: NamedNode[] }[];
  dependencies: GraphDependency[];
  // The prefixes the graphs declare; the well-known ones need not be among them.
  prefixes: Record<string, string>;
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
  exportName,
  onOpen,
}: Omit<DependencyGraphProps, "languages" | "fallback">) {
  const { l10n } = useLocalization();
  const font = fonts();

  const boxes = new Map<string, Box>();
  const names = new Map<string, string>();
  const add = (
    term: NamedNode,
    name: string,
    iri: NamedNode,
    node: Omit<ViewNode, "term">,
    mark?: { label: string; title: string },
  ) => {
    names.set(term.value, name);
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
      tooltip: name === iri.value ? name : `${name}\n${iri.value}`,
    });
  };
  const prefixOf = (iri: NamedNode) => graphPrefix(iri, prefixes, wellKnownPrefixes);
  // With the prefix of its namespace after its name, as a term's box in the sidebar's graph has it.
  for (const { file, iri, name, types } of graphs) {
    const own = prefixOf(iri);
    const mark = own && { label: own.prefix, title: own.namespace };
    add(file, name, iri, { ...kindOf(types), movable: false }, mark);
  }
  // Imported from elsewhere, named by its prefix or else its IRI: there is no graph here to open.
  for (const { to } of dependencies) {
    if (boxes.has(to.value)) continue;
    const short = to.value.replace(/^https?:\/\//, "").replace(/[#/]$/, "");
    add(to, prefixOf(to)?.prefix ?? (short || to.value), to, {
      kind: "resource",
      imported: true,
      inert: true,
      movable: false,
    });
  }

  const byEdge = new Map<string, GraphDependency>();
  // What a graph refers to in one that comes with its imports is no line of its own: only a missing
  // import is.
  const reaches = importsReach(dependencies);
  const drawn = dependencies.filter(
    ({ from, to, imports, shapes }) => imports || shapes || !reaches(from, to),
  );
  const edges = drawn.map((dependency): GraphEdge => {
    const [from, to] = [dependency.from.value, dependency.to.value];
    const kind = dependency.imports ? "imports" : dependency.shapes ? "shapesLink" : "uses";
    const key = `${kind} ${from} ${to}`;
    byEdge.set(key, dependency);
    return { key, from, to, kind, forward: [], backward: [] };
  });

  // How many things a line stands for, where there are any.
  const labels = new Map<string, EdgeLabel>();
  for (const { key } of edges) {
    const { terms } = byEdge.get(key)!;
    if (!terms) continue;
    const text = String(terms);
    labels.set(key, {
      key,
      text,
      lines: [text],
      width: Math.ceil(measure(text, font.label)) + 2 * LABEL_PAD + 4,
      height: LABEL_LINE + 2 * LABEL_PAD,
    });
  }

  const edgeTitle = ({ key }: GraphEdge) => {
    const { from, to, imports, shapes, terms } = byEdge.get(key)!;
    return [
      `${names.get(from.value)} → ${names.get(to.value)}`,
      imports && l10n.getString("dataset-graph-imports"),
      shapes && l10n.getString("dataset-graph-shapes"),
      terms > 0 && l10n.getString("dataset-graph-terms", { count: terms }),
    ]
      .filter(Boolean)
      .join("\n");
  };

  const layout = use(layoutGraph([...boxes.values()], edges, labels, layoutOptions));
  return (
    <GraphView
      baseLayout={layout}
      saved={new Map()}
      onMove={() => {}}
      boxes={boxes}
      edges={edges}
      labels={labels}
      edgeTitle={edgeTitle}
      onToggleOpened={() => {}}
      onOpen={(node) => onOpen(node.term as NamedNode)}
      exportName={exportName}
    />
  );
}
