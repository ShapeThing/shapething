import ELK, { type ElkNode } from "elkjs/lib/elk.bundled.js";
import type { GraphEdge } from "./graphModel.ts";

// What a node shows, measured: its title and the rows of its box.
export type BoxSize = { key: string; width: number; height: number };
// A line's label, measured; laid out at the line's start, by the box it leaves (a shape for a
// target line), which costs the graph no width the way a label in the line's middle does.
// ELK leaves a label without text unplaced: `text` is needed.
export type EdgeLabel = { key: string; text: string; width: number; height: number };

export type Point = { x: number; y: number };
export type LaidOutNode = { key: string; x: number; y: number; width: number; height: number };
export type LaidOutEdge = {
  key: string;
  points: Point[];
  label?: { x: number; y: number; width: number; height: number };
};
export type Layout = {
  width: number;
  height: number;
  // Where the boxes without any line start, under their heading, if there are any.
  loose?: Point;
  nodes: Map<string, LaidOutNode>;
  edges: Map<string, LaidOutEdge>;
};

const elk = new ELK();

// ELK's own padding around the graph, kept for the block of loose boxes.
const PADDING = 12;
const LOOSE_SPACING = 40;
const LOOSE_HEADING = 24;
const LOOSE_GAP = 16;

// Layered, superclasses on top: the hierarchy reads like the tree, the properties run across it.
// Orthogonal lines with merged endpoints and few crossings; components packed side by side.
const graphOptions = {
  "elk.algorithm": "layered",
  "elk.direction": "UP",
  "elk.edgeRouting": "ORTHOGONAL",
  "elk.layered.mergeEdges": "true",
  "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
  "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
  "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
  "elk.layered.spacing.nodeNodeBetweenLayers": "64",
  "elk.spacing.nodeNode": "24",
  "elk.spacing.edgeNode": "16",
  "elk.spacing.edgeEdge": "10",
  "elk.layered.spacing.edgeNodeBetweenLayers": "16",
  "elk.separateConnectedComponents": "true",
  "elk.spacing.componentComponent": "40",
  "elk.aspectRatio": "1.4",
  // At most four boxes side by side in a layer: the rest of many siblings (all the shapes of one
  // class) go a layer further, so the graph grows down rather than only sideways.
  "elk.layered.layering.strategy": "COFFMAN_GRAHAM",
  "elk.layered.layering.coffmanGraham.layerBound": "4",
};

// The hierarchy decides the layers; a property line only where it doesn't cost one.
const edgeOptions = (edge: GraphEdge) => ({
  "elk.layered.priority.direction": edge.kind === "property" ? "0" : "10",
  "elk.layered.priority.straightness": edge.kind === "property" ? "0" : "5",
});

const layouts = new Map<string, Promise<Layout>>();

// The same promise for the same graph, so switching tabs or filters back doesn't lay it out again.
export function layoutGraph(
  nodes: BoxSize[],
  edges: GraphEdge[],
  labels: Map<string, EdgeLabel>,
): Promise<Layout> {
  const signature = JSON.stringify([
    nodes.map((n) => [n.key, n.width, n.height]),
    edges.map((e) => [e.key, labels.get(e.key)?.width, labels.get(e.key)?.height]),
  ]);
  let layout = layouts.get(signature);
  if (!layout) {
    layout = runLayout(nodes, edges, labels);
    layouts.set(signature, layout);
    // A handful is enough to go back and forth between filters.
    if (layouts.size > 12) layouts.delete(layouts.keys().next().value!);
  }
  return layout;
}

async function runLayout(
  nodes: BoxSize[],
  edges: GraphEdge[],
  labels: Map<string, EdgeLabel>,
): Promise<Layout> {
  // Boxes without a line are laid out apart, as a block below the rest.
  const linked = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
  const connected = nodes.filter((node) => linked.has(node.key));
  const loose = nodes.filter((node) => !linked.has(node.key));

  const graph: ElkNode = {
    id: "root",
    layoutOptions: graphOptions,
    children: connected.map(({ key, width, height }) => ({ id: key, width, height })),
    edges: edges.map((edge) => {
      const label = labels.get(edge.key);
      return {
        id: edge.key,
        sources: [edge.from],
        targets: [edge.to],
        layoutOptions: edgeOptions(edge),
        ...(label && {
          labels: [
            {
              id: `${edge.key} label`,
              text: label.text,
              width: label.width,
              height: label.height,
              layoutOptions: { "elk.edgeLabels.placement": "TAIL" },
            },
          ],
        }),
      };
    }),
  };
  const result = await elk.layout(graph);

  const laidOutNodes = new Map<string, LaidOutNode>();
  for (const child of result.children ?? []) {
    laidOutNodes.set(child.id, {
      key: child.id,
      x: child.x ?? 0,
      y: child.y ?? 0,
      width: child.width ?? 0,
      height: child.height ?? 0,
    });
  }
  const laidOutEdges = new Map<string, LaidOutEdge>();
  for (const edge of result.edges ?? []) {
    const section = edge.sections?.[0];
    if (!section) continue;
    const label = edge.labels?.[0];
    laidOutEdges.set(edge.id, {
      key: edge.id,
      points: [section.startPoint, ...(section.bendPoints ?? []), section.endPoint],
      ...(label && {
        label: {
          x: label.x ?? 0,
          y: label.y ?? 0,
          width: label.width ?? 0,
          height: label.height ?? 0,
        },
      }),
    });
  }
  let width = connected.length ? (result.width ?? 0) : 0;
  let height = connected.length ? (result.height ?? 0) : 0;
  let looseAt: Point | undefined;
  if (loose.length) {
    // Rows as wide as the graph above, or about square without one; in the order they come.
    const area = loose.reduce(
      (sum, node) => sum + (node.width + LOOSE_GAP) * (node.height + LOOSE_GAP),
      0,
    );
    const rowWidth = Math.max(
      width - 2 * PADDING,
      Math.sqrt(area * 1.6),
      ...loose.map((n) => n.width),
    );
    looseAt = { x: PADDING, y: height ? height + LOOSE_SPACING : PADDING };
    let x = 0;
    let y = looseAt.y + LOOSE_HEADING;
    let rowHeight = 0;
    for (const node of loose) {
      if (x > 0 && x + node.width > rowWidth) {
        x = 0;
        y += rowHeight + LOOSE_GAP;
        rowHeight = 0;
      }
      laidOutNodes.set(node.key, {
        key: node.key,
        x: PADDING + x,
        y,
        width: node.width,
        height: node.height,
      });
      x += node.width + LOOSE_GAP;
      rowHeight = Math.max(rowHeight, node.height);
      width = Math.max(width, PADDING + x - LOOSE_GAP + PADDING);
    }
    height = y + rowHeight + PADDING;
  }
  return {
    width,
    height,
    ...(looseAt && { loose: looseAt }),
    nodes: laidOutNodes,
    edges: laidOutEdges,
  };
}
