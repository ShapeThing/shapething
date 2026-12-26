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
  // The graph's extent: from (left, top), 0 unless a box was moved further out (pinLayout).
  left?: number;
  top?: number;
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

// The hierarchy decides the layers; a property line, or one between graphs that is not declared, only
// where it doesn't cost one.
const isLoose = ({ kind }: GraphEdge) =>
  kind === "property" || kind === "uses" || kind === "usesImported";
const edgeOptions = (edge: GraphEdge) => ({
  "elk.layered.priority.direction": isLoose(edge) ? "0" : "10",
  "elk.layered.priority.straightness": isLoose(edge) ? "0" : "5",
});

type LabelPlacement = "TAIL" | "CENTER";

const layouts = new Map<string, Promise<Layout>>();

// The same promise for the same graph, so switching tabs or filters back doesn't lay it out again.
export function layoutGraph(
  nodes: BoxSize[],
  edges: GraphEdge[],
  labels: Map<string, EdgeLabel>,
  // ELK's, over the ones above.
  options: Record<string, string> = {},
  // Where a line has its label: at its start, or halfway on the line, which takes more room.
  labelPlacement: LabelPlacement = "TAIL",
): Promise<Layout> {
  const signature = JSON.stringify([
    options,
    labelPlacement,
    nodes.map((n) => [n.key, n.width, n.height]),
    edges.map((e) => [e.key, labels.get(e.key)?.width, labels.get(e.key)?.height]),
  ]);
  let layout = layouts.get(signature);
  if (!layout) {
    layout = runLayout(nodes, edges, labels, options, labelPlacement);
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
  options: Record<string, string>,
  labelPlacement: LabelPlacement,
): Promise<Layout> {
  // Boxes without a line are laid out apart, as a block below the rest.
  const linked = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
  const connected = nodes.filter((node) => linked.has(node.key));
  const loose = nodes.filter((node) => !linked.has(node.key));

  const graph: ElkNode = {
    id: "root",
    layoutOptions: { ...graphOptions, ...options },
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
              layoutOptions: {
                "elk.edgeLabels.placement": labelPlacement,
                "elk.edgeLabels.inline": String(labelPlacement === "CENTER"),
              },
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

// The layout with the boxes in `pinned` moved to where the user put them (st:graphX, st:graphY).
// ELK can't lay the rest out around them, so the others stay where it put them; the lines of a
// moved box run straight between the boxes' edges, their labels by the box they leave.
export function pinLayout(layout: Layout, edges: GraphEdge[], pinned: Map<string, Point>): Layout {
  if (!pinned.size) return layout;
  const nodes = new Map(layout.nodes);
  for (const [key, at] of pinned) {
    const node = nodes.get(key);
    if (node) nodes.set(key, { ...node, x: at.x, y: at.y });
  }
  const laidOutEdges = new Map(layout.edges);
  for (const edge of edges) {
    const laidOut = layout.edges.get(edge.key);
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (!laidOut || !from || !to || !(pinned.has(edge.from) || pinned.has(edge.to))) continue;
    const points = orthogonalRoute(from, to);
    const label = laidOut.label && {
      ...laidOut.label,
      ...labelAt(points[0]!, points[1]!, laidOut.label),
    };
    laidOutEdges.set(edge.key, { key: edge.key, points, ...(label && { label }) });
  }
  const boxes = [...nodes.values()];
  const left = Math.min(layout.left ?? 0, ...boxes.map((node) => node.x - PADDING));
  const top = Math.min(layout.top ?? 0, ...boxes.map((node) => node.y - PADDING));
  const right = Math.max(
    (layout.left ?? 0) + layout.width,
    ...boxes.map((node) => node.x + node.width + PADDING),
  );
  const bottom = Math.max(
    (layout.top ?? 0) + layout.height,
    ...boxes.map((node) => node.y + node.height + PADDING),
  );
  return {
    ...layout,
    left,
    top,
    width: right - left,
    height: bottom - top,
    nodes,
    edges: laidOutEdges,
  };
}

const center = (node: LaidOutNode): Point => ({
  x: node.x + node.width / 2,
  y: node.y + node.height / 2,
});

// A line between two boxes in right angles, as ELK draws its own (pathOf rounds the corners):
// out of the facing sides, across halfway between them. Stacked boxes connect top to bottom,
// boxes side by side left to right; overlapping ones by their centres' nearest sides.
function orthogonalRoute(from: LaidOutNode, to: LaidOutNode): Point[] {
  const a = center(from);
  const b = center(to);
  const gapY = Math.max(to.y - (from.y + from.height), from.y - (to.y + to.height));
  const gapX = Math.max(to.x - (from.x + from.width), from.x - (to.x + to.width));
  if (gapY >= gapX) {
    const down = b.y > a.y;
    const start = { x: a.x, y: down ? from.y + from.height : from.y };
    const end = { x: b.x, y: down ? to.y : to.y + to.height };
    if (Math.abs(start.x - end.x) < 1) return [start, { x: start.x, y: end.y }];
    const middle = (start.y + end.y) / 2;
    return [start, { x: start.x, y: middle }, { x: end.x, y: middle }, end];
  }
  const right = b.x > a.x;
  const start = { x: right ? from.x + from.width : from.x, y: a.y };
  const end = { x: right ? to.x : to.x + to.width, y: b.y };
  if (Math.abs(start.y - end.y) < 1) return [start, { x: end.x, y: start.y }];
  const middle = (start.x + end.x) / 2;
  return [start, { x: middle, y: start.y }, { x: middle, y: end.y }, end];
}

// A line's label next to its start, along the line, as ELK puts it (TAIL).
function labelAt(start: Point, end: Point, size: { width: number; height: number }): Point {
  const length = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const along = Math.min(length / 2, Math.hypot(size.width, size.height) / 2 + 6);
  return {
    x: start.x + ((end.x - start.x) / length) * along - size.width / 2,
    y: start.y + ((end.y - start.y) / length) * along - size.height / 2,
  };
}
