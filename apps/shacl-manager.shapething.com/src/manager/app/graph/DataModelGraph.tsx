import { Localized, useLocalization } from "@fluent/react";
import {
  startTransition,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { Link, useLocation } from "react-router";
import { useCommit, useDataModel } from "../../data-model/dataModelContext.ts";
import { graphPosition, setGraphPosition } from "../../data-model/editGraphs.ts";
import type { DataModel } from "../../data-model/loadDataModel.ts";
import type { Resource } from "../../data-model/rdf.ts";
import { termToSegment } from "../../data-model/segments.ts";
import { useCached } from "../../data-model/storeCache.ts";
import type { TreeNode } from "../../data-model/tree.ts";
import { markOf, ownLabel } from "../navigation/navigation.ts";
import { termTitle, useTermLabel } from "../termLabel.ts";
import { buildGraphModel, type Attribute, type GraphEdge, type GraphNode } from "./graphModel.ts";
import { download, graphSvg } from "./exportSvg.ts";
import {
  graphAnonymousSuperClasses,
  graphOperands,
  graphPropertyTargets,
  graphRelations,
} from "./graphRelations.ts";
import { layoutGraph, pinLayout, type BoxSize, type Layout, type Point } from "./layout.ts";
import "./graph.css";

// A node's box: a header with its kind, label and prefix, then its listed properties.
const PAD_X = 10;
const HEADER = 26;
const ROW = 16;
const ROWS_PAD = 6;
const MAX_ROWS = 8;
const MIN_WIDTH = 96;
const MAX_WIDTH = 260;
const ICON = 14;
const LABEL_LINE = 13;
const LABEL_PAD = 3;
// Around the boxes that show, for fitting them in view and exporting them.
const BOUNDS_PADDING = 12;
// The toolbar above a box: its height, and the width of each of its buttons.
const TOOLBAR = 26;
const TOOL = 26;

// A line's label, one or more lines of text, laid out at the line's start (layout.ts).
type EdgeLabel = { key: string; text: string; lines: string[]; width: number; height: number };
// The zoom the graph starts at, at least, so its text reads.
const READABLE = 0.85;

type LinkProps = {
  linkTo: (segment: string, node: TreeNode) => string;
  alsoActiveAt?: (segment: string, node: TreeNode) => string | undefined;
};

type Row = { property: string; value?: string; title: string };
type Box = BoxSize & {
  graphNode: GraphNode;
  title: string;
  mark?: { label: string; title: string; own: boolean };
  rows: Row[];
  // How many rows a long list hides when closed, and whether it is open.
  more: number;
  opened: boolean;
  tooltip: string;
};

let canvas: HTMLCanvasElement | undefined;
function measure(text: string, font: string): number {
  canvas ??= document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  context.font = font;
  return context.measureText(text).width;
}

// The text, cut with an ellipsis where it would be wider than `max`.
function fit(text: string, font: string, max: number): string {
  if (measure(text, font) <= max) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measure(`${text.slice(0, middle)}…`, font) <= max) low = middle;
    else high = middle - 1;
  }
  return `${text.slice(0, low)}…`;
}

const fonts = () => {
  // The font the graph renders in: the sidebar's, not the document's default.
  const element = document.querySelector(".st-manager__sidebar") ?? document.body;
  const family = getComputedStyle(element).fontFamily || "sans-serif";
  return {
    title: `600 12px ${family}`,
    mark: `10px ${family}`,
    row: `11px ${family}`,
    label: `10.5px ${family}`,
  };
};

const edgeKindLabels = {
  subClassOf: "graph-subclass-of",
  targetClass: "graph-targets",
  operand: "graph-operand",
  // The properties and which end of them: the first line of the tooltip.
  targetSubjectsOf: "graph-targets",
  targetObjectsOf: "graph-targets",
  targetSubjectsAndObjectsOf: "graph-targets",
} as const;

// What a target line says on it: which end of the property.
const targetLabels = {
  targetSubjectsOf: "graph-subjects-of",
  targetObjectsOf: "graph-objects-of",
  targetSubjectsAndObjectsOf: "graph-subjects-and-objects-of",
} as const;

// The classes and shapes the sidebar's filters leave, as boxes and lines.
// propertyTargets: a line from a shape with sh:targetSubjectsOf / sh:targetObjectsOf to the class
// that implies (the properties' domain or range); only when knowledge and shapes are both shown.
export function DataModelGraph({
  trees,
  allTrees,
  propertyTargets: showTargets,
  moving = false,
  ...links
}: {
  trees: TreeNode[][];
  // The trees without the sidebar's filters: the graph is laid out from these, so every box keeps
  // its place whatever the filters leave of it, and a moved box's position means the same in all.
  allTrees: TreeNode[][];
  propertyTargets?: boolean;
  // The panel it is in is growing or shrinking: the graph holds still, and only moves to the active
  // node once that is done.
  moving?: boolean;
} & LinkProps) {
  const dataModel = useDataModel();
  const commit = useCommit();
  const relations = useCached(graphRelations(dataModel));
  const termLabel = useTermLabel();
  const { l10n } = useLocalization();
  const extras = {
    operands: graphOperands(dataModel),
    anonymousSuperClasses: graphAnonymousSuperClasses(dataModel),
  };
  // What the filters leave, drawn; and everything, laid out.
  const model = buildGraphModel(trees, relations, {
    ...extras,
    propertyTargets: showTargets ? graphPropertyTargets(dataModel) : [],
  });
  const fullModel = buildGraphModel(allTrees, relations, {
    ...extras,
    propertyTargets: graphPropertyTargets(dataModel),
  });
  const font = fonts();
  // The boxes whose long list of properties is opened.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  // In a transition: the graph stays as it is, rather than show it is loading, until the new
  // layout is there.
  const toggleOpened = (key: string) =>
    startTransition(() =>
      setOpened((current) => {
        const next = new Set(current);
        if (!next.delete(key)) next.add(key);
        return next;
      }),
    );

  const valueOf = (attribute: Attribute) => {
    const value = attribute.target ?? attribute.datatype;
    return value && termLabel(value);
  };
  const allBoxes = new Map<string, Box>();
  for (const graphNode of fullModel.nodes) {
    const { node } = graphNode;
    const mark = markOf(node.term, node, dataModel);
    const attributes = [...graphNode.attributes].sort((a, b) =>
      termLabel(a.property).localeCompare(termLabel(b.property)),
    );
    const long = attributes.length > MAX_ROWS;
    const open = long && opened.has(graphNode.key);
    const shown = long && !open ? attributes.slice(0, MAX_ROWS - 1) : attributes;
    const markWidth = mark ? measure(mark.label, font.mark) + 10 : 0;
    const rowWidth = (row: Row) =>
      measure(row.property, font.row) + (row.value ? measure(` ${row.value}`, font.row) : 0);
    const rows = shown.map((attribute): Row => {
      const value = valueOf(attribute);
      return {
        property: termLabel(attribute.property),
        ...(value && { value }),
        title: [termTitle(attribute.property, dataModel), value].filter(Boolean).join(" → "),
      };
    });
    const more = long ? attributes.length - (MAX_ROWS - 1) : 0;
    const titleText = termLabel(node.term);
    const contentWidth = Math.max(
      ICON + measure(titleText, font.title) + markWidth + 6,
      ...rows.map(rowWidth),
    );
    const width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, contentWidth + 2 * PAD_X)));
    const inner = width - 2 * PAD_X;
    const rowCount = rows.length + (more ? 1 : 0);
    allBoxes.set(graphNode.key, {
      key: graphNode.key,
      width,
      height: HEADER + (rowCount ? rowCount * ROW + ROWS_PAD * 2 : 0),
      graphNode,
      title: fit(titleText, font.title, inner - ICON - markWidth - 4),
      ...(mark && {
        mark: { label: mark.label, title: mark.title, own: node.origin === "managed" },
      }),
      rows: rows.map((row) => {
        const property = fit(row.property, font.row, inner);
        const rest = inner - measure(property, font.row);
        return {
          ...row,
          property,
          ...(row.value && { value: fit(` ${row.value}`, font.row, rest) }),
        };
      }),
      more,
      opened: open,
      tooltip: [titleText, termTitle(node.term, dataModel)].join("\n"),
    });
  }

  const labels = new Map<string, EdgeLabel>();
  for (const edge of fullModel.edges) {
    // A target line says which end of the property: its subjects or its objects.
    // A property line has no label: its box lists the properties by name, the line only connects.
    if (edge.kind === "property") continue;
    const names = [...edge.forward, ...edge.backward].map((property) => termLabel(property));
    if (!names.length) continue;
    // A target line says which end of its properties, over two lines: "subjects of" above
    // "has broader +7".
    const side = targetLabels[edge.kind as keyof typeof targetLabels];
    const lines = [
      ...(side ? [l10n.getString(side)] : []),
      fit(names[0]!, font.label, 120) + (names.length > 1 ? ` +${names.length - 1}` : ""),
    ];
    labels.set(edge.key, {
      key: edge.key,
      text: lines.join(" "),
      lines,
      width: Math.ceil(Math.max(...lines.map((line) => measure(line, font.label)))) + 8,
      height: lines.length * LABEL_LINE + 2 * LABEL_PAD,
    });
  }

  if (!model.nodes.length) {
    return (
      <p>
        <Localized id="sidebar-no-match" />
      </p>
    );
  }

  const layout = use(layoutGraph([...allBoxes.values()], fullModel.edges, labels));
  // The boxes the filters leave, as laid out with all of them; as the filtered trees have them (a
  // class only there for its subclasses is context).
  const boxes = new Map<string, Box>();
  for (const graphNode of model.nodes) {
    const box = allBoxes.get(graphNode.key);
    if (box) boxes.set(graphNode.key, { ...box, graphNode });
  }
  // Where the user moved boxes to, saved on their nodes. A blank node has no lasting identity to
  // save it on: it stays where the layout puts it.
  const saved = new Map<string, Point>();
  for (const box of boxes.values()) {
    const { term } = box.graphNode.node;
    const at = term.termType === "NamedNode" ? graphPosition(dataModel, term) : undefined;
    if (at) saved.set(box.key, at);
  }
  const move = (key: string, at: Point | undefined) =>
    commit(setGraphPosition(dataModel, boxes.get(key)!.graphNode.node.term, at));
  const edgeTitle = (edge: GraphEdge) => {
    const name = (key: string) => termLabel(boxes.get(key)!.graphNode.node.term);
    const list = (properties: Resource[]) => properties.map((p) => termLabel(p)).join(", ");
    return [
      edge.forward.length && `${name(edge.from)} → ${name(edge.to)}: ${list(edge.forward)}`,
      edge.backward.length && `${name(edge.to)} → ${name(edge.from)}: ${list(edge.backward)}`,
      edge.kind !== "property" &&
        `${name(edge.from)} ${l10n.getString(edgeKindLabels[edge.kind as keyof typeof edgeKindLabels])} ${name(edge.to)}`,
    ]
      .filter(Boolean)
      .join("\n");
  };

  return (
    <GraphView
      baseLayout={layout}
      saved={saved}
      onMove={move}
      boxes={boxes}
      edges={model.edges}
      labels={labels}
      edgeTitle={edgeTitle}
      dataModel={dataModel}
      onToggleOpened={toggleOpened}
      moving={moving}
      {...links}
    />
  );
}

type View = { x: number; y: number; scale: number };

// The line through elk's bend points, its corners rounded.
const RADIUS = 8;
function pathOf(points: Point[]): string {
  const [first, ...rest] = points;
  if (!first) return "";
  let d = `M${first.x} ${first.y}`;
  rest.forEach((point, index) => {
    const before = points[index]!;
    const after = rest[index + 1];
    if (!after) {
      d += ` L${point.x} ${point.y}`;
      return;
    }
    // As round as the shorter of the two segments allows.
    const radius = Math.min(
      RADIUS,
      Math.hypot(point.x - before.x, point.y - before.y) / 2,
      Math.hypot(after.x - point.x, after.y - point.y) / 2,
    );
    const towards = (from: Point, to: Point) => {
      const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      return {
        x: from.x + ((to.x - from.x) / length) * radius,
        y: from.y + ((to.y - from.y) / length) * radius,
      };
    };
    const start = towards(point, before);
    const end = towards(point, after);
    d += ` L${start.x} ${start.y} Q${point.x} ${point.y} ${end.x} ${end.y}`;
  });
  return d;
}

function GraphView({
  baseLayout,
  saved,
  onMove,
  boxes,
  edges,
  labels,
  edgeTitle,
  dataModel,
  onToggleOpened,
  moving,
  linkTo,
  alsoActiveAt,
}: {
  // As ELK laid it out; shown with the moved boxes where they were put (pinLayout).
  baseLayout: Layout;
  saved: Map<string, Point>;
  onMove: (key: string, at: Point | undefined) => void;
  boxes: Map<string, Box>;
  edges: GraphEdge[];
  labels: Map<string, EdgeLabel>;
  edgeTitle: (edge: GraphEdge) => string;
  dataModel: DataModel;
  onToggleOpened: (key: string) => void;
  moving: boolean;
} & LinkProps) {
  const { pathname } = useLocation();
  // The box being dragged by its handle, and where to.
  const [dragging, setDragging] = useState<{ key: string; at: Point }>();
  const pinned = new Map(saved);
  if (dragging) pinned.set(dragging.key, dragging.at);
  const layout = pinLayout(baseLayout, edges, pinned);
  // What shows of the graph: the boxes the filters leave, with a margin.
  const shown = [...boxes.keys()].flatMap((key) => layout.nodes.get(key) ?? []);
  const left = Math.min(...shown.map((node) => node.x)) - BOUNDS_PADDING;
  const top = Math.min(...shown.map((node) => node.y)) - BOUNDS_PADDING;
  const bounds = {
    left,
    top,
    width: Math.max(...shown.map((node) => node.x + node.width)) + BOUNDS_PADDING - left,
    height: Math.max(...shown.map((node) => node.y + node.height)) + BOUNDS_PADDING - top,
  };
  const wrapper = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const [hovered, setHovered] = useState<string>();
  // The line under the pointer, or whose label is: both light up.
  const [hoveredEdge, setHoveredEdge] = useState<string>();
  // Whether the user panned or zoomed since the graph last fitted its wrapper.
  const touched = useRef(false);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  // Moving to the active node glides; panning and zooming by hand don't.
  const [gliding, setGliding] = useState(false);

  const at = (path: string | undefined) =>
    !!path && (pathname === path || pathname.startsWith(`${path}/`));
  const isActive = (box: Box) => {
    const { node } = box.graphNode;
    const segment = termToSegment(node.term, dataModel);
    return at(linkTo(segment, node)) || at(alsoActiveAt?.(segment, node));
  };
  const activeKey = [...boxes.values()].find(isActive)?.key;

  const fitView = () => {
    const element = wrapper.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const margin = 16;
    const scale = Math.min(
      1,
      (width - 2 * margin) / Math.max(bounds.width, 1),
      (height - 2 * margin) / Math.max(bounds.height, 1),
    );
    setView({
      scale,
      x: (width - bounds.width * scale) / 2 - bounds.left * scale,
      y: Math.max(margin, (height - bounds.height * scale) / 2) - bounds.top * scale,
    });
  };

  // The first view: everything when it fits at a size to read, otherwise readable around the
  // active node, or the top of the graph.
  const startView = () => {
    const element = wrapper.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const margin = 16;
    const fits = Math.min(
      (width - 2 * margin) / Math.max(bounds.width, 1),
      (height - 2 * margin) / Math.max(bounds.height, 1),
    );
    if (fits >= READABLE) return fitView();
    const active = activeKey ? layout.nodes.get(activeKey) : undefined;
    setView(
      active
        ? {
            scale: READABLE,
            x: width / 2 - (active.x + active.width / 2) * READABLE,
            y: height / 2 - (active.y + active.height / 2) * READABLE,
          }
        : {
            scale: READABLE,
            x: width / 2 - (bounds.left + bounds.width / 2) * READABLE,
            y: margin - bounds.top * READABLE,
          },
    );
  };

  // Where the wrapper was on screen: when it moves or changes size, the graph moves the other way, so
  // it stays where it is on screen.
  const placed = useRef<DOMRect | null>(null);
  const keepPlace = () => {
    const element = wrapper.current;
    if (!element || !placed.current) return;
    const next = element.getBoundingClientRect();
    const dx = placed.current.left - next.left;
    const dy = placed.current.top - next.top;
    placed.current = next;
    if (!dx && !dy) return;
    setView((current) => ({ ...current, x: current.x + dx, y: current.y + dy }));
  };
  // The panel settling into the sidebar or over the page moves the wrapper: kept in place before
  // that is painted, not a frame later as the observer would.
  useLayoutEffect(keepPlace, [moving]);

  // Opening or closing a box's list lays the graph out again; that box stays where it was on screen.
  const anchor = useRef<{ key: string; x: number; y: number } | null>(null);
  const toggleOpened = (key: string) => {
    const laidOut = layout.nodes.get(key);
    if (laidOut) {
      anchor.current = {
        key,
        x: view.x + laidOut.x * view.scale,
        y: view.y + laidOut.y * view.scale,
      };
    }
    onToggleOpened(key);
  };

  useLayoutEffect(() => {
    const kept = anchor.current && layout.nodes.get(anchor.current.key);
    if (anchor.current && kept) {
      const { x, y } = anchor.current;
      setView((current) => ({
        ...current,
        x: x - kept.x * current.scale,
        y: y - kept.y * current.scale,
      }));
    } else {
      touched.current = false;
      startView();
    }
    anchor.current = null;
    const element = wrapper.current;
    if (!element) return;
    // Expanding or collapsing the graph, or resizing the sidebar, keeps the zoom and the graph
    // where it is on screen: only the edges of what shows of it move.
    placed.current = element.getBoundingClientRect();
    const observer = new ResizeObserver(keepPlace);
    observer.observe(element);
    return () => observer.disconnect();
    // Not on moving a box: the rest of the graph stays as it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseLayout]);

  // The filters leave other boxes: they keep their places, and come into view as the graph would
  // first show them.
  const shownKeys = [...boxes.keys()].join("\n");
  const previousShown = useRef(shownKeys);
  useLayoutEffect(() => {
    if (previousShown.current === shownKeys) return;
    previousShown.current = shownKeys;
    touched.current = false;
    startView();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKeys]);

  // When another node becomes active, it moves to the middle, at the same zoom; while the panel is
  // growing or shrinking, once it is done, in the size it has then. Once the panel is done, the
  // active node moves to the middle anyway, active before or not. A frame later, so the graph has
  // first kept its place on screen through the panel's last change of size (keepPlace).
  const previousActive = useRef(activeKey);
  const wasMoving = useRef(moving);
  useEffect(() => {
    const settled = wasMoving.current && !moving;
    wasMoving.current = moving;
    if (moving || (activeKey === previousActive.current && !settled)) return;
    previousActive.current = activeKey;
    const laidOut = activeKey && layout.nodes.get(activeKey);
    const element = wrapper.current;
    if (!laidOut || !element) return;
    const frame = requestAnimationFrame(() => {
      const { width, height } = element.getBoundingClientRect();
      touched.current = true;
      setGliding(true);
      setView((current) => ({
        scale: current.scale,
        x: width / 2 - (laidOut.x + laidOut.width / 2) * current.scale,
        y: height / 2 - (laidOut.y + laidOut.height / 2) * current.scale,
      }));
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, baseLayout, moving]);

  const zoomAt = (factor: number, cx: number, cy: number) => {
    touched.current = true;
    setView((current) => {
      const scale = Math.min(4, Math.max(0.05, current.scale * factor));
      const ratio = scale / current.scale;
      return { scale, x: cx - (cx - current.x) * ratio, y: cy - (cy - current.y) * ratio };
    });
  };

  // Not a React handler: a wheel listener has to be active to keep the page from scrolling.
  useEffect(() => {
    const element = wrapper.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      // A pinch on a touchpad comes as a wheel with ctrlKey. Small steps: a mouse wheel's notch
      // (a deltaY of about 100) zooms by about a fifth.
      if (event.ctrlKey || event.metaKey) {
        zoomAt(
          Math.exp(-event.deltaY * 0.002),
          event.clientX - rect.left,
          event.clientY - rect.top,
        );
      } else {
        touched.current = true;
        setView((current) => ({
          ...current,
          x: current.x - event.deltaX,
          y: current.y - event.deltaY,
        }));
      }
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    setGliding(false);
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
    dragged.current = false;
  };
  const onPointerMove = (event: PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 4) return;
    if (!start.moved) (event.currentTarget as Element).setPointerCapture(event.pointerId);
    start.moved = true;
    dragged.current = true;
    touched.current = true;
    drag.current = { x: event.clientX, y: event.clientY, moved: true };
    setView((current) => ({ ...current, x: current.x + dx, y: current.y + dy }));
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  // Dragging a box by its handle; dropped, it stays there (st:graphX, st:graphY).
  const nodeDrag = useRef<{ key: string; pointer: Point; from: Point } | null>(null);
  const onHandleDown = (key: string, event: PointerEvent) => {
    if (event.button !== 0) return;
    const laidOut = layout.nodes.get(key);
    if (!laidOut) return;
    // Not a pan of the graph.
    event.stopPropagation();
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    setGliding(false);
    nodeDrag.current = {
      key,
      pointer: { x: event.clientX, y: event.clientY },
      from: { x: laidOut.x, y: laidOut.y },
    };
  };
  const onHandleMove = (event: PointerEvent) => {
    const start = nodeDrag.current;
    if (!start) return;
    setDragging({
      key: start.key,
      at: {
        x: start.from.x + (event.clientX - start.pointer.x) / view.scale,
        y: start.from.y + (event.clientY - start.pointer.y) / view.scale,
      },
    });
  };
  const onHandleUp = () => {
    nodeDrag.current = null;
    if (dragging) onMove(dragging.key, dragging.at);
    setDragging(undefined);
  };

  // Hovering a box: it, its lines and the boxes at their other ends stay; the rest steps back.
  // Hovering a line or its label: that line and its two boxes stay.
  const focusEdge = hovered ? undefined : edges.find((edge) => edge.key === hoveredEdge);
  const connected = new Set<string>();
  if (hovered) {
    connected.add(hovered);
    for (const edge of edges) {
      if (edge.from === hovered) connected.add(edge.to);
      if (edge.to === hovered) connected.add(edge.from);
    }
  } else if (focusEdge) {
    connected.add(focusEdge.from).add(focusEdge.to);
  }
  const focused = !!hovered || !!focusEdge;
  const dimmedBox = (key: string) => focused && !connected.has(key);
  const dimmedEdge = (edge: GraphEdge) =>
    hovered
      ? !(edge.from === hovered || edge.to === hovered) &&
        !(connected.has(edge.from) && connected.has(edge.to))
      : !!focusEdge && edge.key !== focusEdge.key;

  const center = () => {
    const rect = wrapper.current!.getBoundingClientRect();
    return [rect.width / 2, rect.height / 2] as const;
  };

  return (
    <div
      ref={wrapper}
      className="st-graph"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={(event) => {
        // The end of a drag over a node isn't a click on it.
        if (dragged.current) {
          event.preventDefault();
          event.stopPropagation();
          dragged.current = false;
        }
      }}
    >
      <svg ref={svg} className="st-graph__svg">
        <defs>
          <marker
            id="st-graph-subclass"
            viewBox="0 0 12 12"
            refX="11"
            refY="6"
            markerWidth="12"
            markerHeight="12"
            markerUnits="userSpaceOnUse"
            orient="auto-start-reverse"
          >
            <path className="st-graph__head st-graph__head--hollow" d="M1 1L11 6L1 11Z" />
          </marker>
          <marker
            id="st-graph-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="8"
            markerHeight="8"
            markerUnits="userSpaceOnUse"
            orient="auto-start-reverse"
          >
            <path className="st-graph__head" d="M1 1L9 5L1 9" />
          </marker>
        </defs>
        <g
          className={`st-graph__viewport${gliding ? " is-gliding" : ""}`}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
          onTransitionEnd={(event) => event.target === event.currentTarget && setGliding(false)}
        >
          {edges.map((edge) => {
            const laidOut = layout.edges.get(edge.key);
            if (!laidOut) return null;
            const head =
              edge.kind === "subClassOf" ? "url(#st-graph-subclass)" : "url(#st-graph-arrow)";
            return (
              <g
                key={edge.key}
                className={[
                  "st-graph__edge",
                  `st-graph__edge--${edge.kind}`,
                  dimmedEdge(edge) && "is-dimmed",
                  focused && !dimmedEdge(edge) && "is-highlighted",
                  hoveredEdge === edge.key && "is-hovered",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onPointerEnter={() => setHoveredEdge(edge.key)}
                onPointerLeave={() => setHoveredEdge(undefined)}
              >
                <title>{edgeTitle(edge)}</title>
                <path
                  d={pathOf(laidOut.points)}
                  markerEnd={edge.kind !== "property" || edge.forward.length ? head : undefined}
                  markerStart={edge.backward.length ? head : undefined}
                />
                {/* Wider and invisible, so the thin line is easy to hover. */}
                <path className="st-graph__edge-hit" d={pathOf(laidOut.points)} />
              </g>
            );
          })}
          {/* Only when any of the boxes without a line shows. */}
          {layout.loose && shown.some((node) => node.y > layout.loose!.y) && (
            <Localized id="graph-loose">
              <text className="st-graph__loose-heading" x={layout.loose.x} y={layout.loose.y + 8} />
            </Localized>
          )}
          {[...boxes.values()].map((box) => {
            const laidOut = layout.nodes.get(box.key);
            if (!laidOut) return null;
            return (
              <GraphBox
                key={box.key}
                box={box}
                x={laidOut.x}
                y={laidOut.y}
                active={box.key === activeKey}
                movable={box.graphNode.node.term.termType === "NamedNode"}
                pinned={saved.has(box.key)}
                dragging={dragging?.key === box.key}
                onHandleDown={(event) => onHandleDown(box.key, event)}
                onHandleMove={onHandleMove}
                onHandleUp={onHandleUp}
                onUnpin={() => onMove(box.key, undefined)}
                dataModel={dataModel}
                dimmed={dimmedBox(box.key)}
                onHover={(on) => setHovered(on ? box.key : undefined)}
                onToggleOpened={() => toggleOpened(box.key)}
                linkTo={linkTo}
              />
            );
          })}
          {/* Over the lines and boxes, so none runs through a label's text. */}
          {edges.map((edge) => {
            const label = labels.get(edge.key);
            const at = layout.edges.get(edge.key)?.label;
            if (!label || !at) return null;
            return (
              <g
                key={edge.key}
                className={[
                  "st-graph__edge-label",
                  dimmedEdge(edge) && "is-dimmed",
                  focused && !dimmedEdge(edge) && "is-highlighted",
                  hoveredEdge === edge.key && "is-hovered",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onPointerEnter={() => setHoveredEdge(edge.key)}
                onPointerLeave={() => setHoveredEdge(undefined)}
              >
                <title>{edgeTitle(edge)}</title>
                <LineLabel label={label} at={at} />
              </g>
            );
          })}
        </g>
      </svg>
      <div className="st-graph__controls" onPointerDown={(event) => event.stopPropagation()}>
        <Localized id="graph-zoom-in" attrs={{ title: true, "aria-label": true }}>
          <button
            type="button"
            className="st-manager__icon-button"
            onClick={() => zoomAt(1.25, ...center())}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </Localized>
        <Localized id="graph-zoom-out" attrs={{ title: true, "aria-label": true }}>
          <button
            type="button"
            className="st-manager__icon-button"
            onClick={() => zoomAt(0.8, ...center())}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M5 12h14" />
            </svg>
          </button>
        </Localized>
        <Localized id="graph-fit" attrs={{ title: true, "aria-label": true }}>
          <button
            type="button"
            className="st-manager__icon-button"
            onClick={() => {
              touched.current = false;
              fitView();
            }}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            </svg>
          </button>
        </Localized>
        <Localized id="graph-export" attrs={{ title: true, "aria-label": true }}>
          <button
            type="button"
            className="st-manager__icon-button"
            onClick={() => {
              if (!svg.current || !wrapper.current) return;
              const background = getComputedStyle(wrapper.current)
                .getPropertyValue("--st-manager-surface")
                .trim();
              download(
                graphSvg(svg.current, bounds, background || "white"),
                "image/svg+xml",
                `${ownLabel(dataModel) ?? "data-model"}-graph.svg`,
              );
            }}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M12 4v11M7 10l5 5l5 -5M5 20h14" />
            </svg>
          </button>
        </Localized>
      </div>
    </div>
  );
}

function GraphBox({
  box,
  x,
  y,
  active,
  movable,
  pinned,
  dragging,
  onHandleDown,
  onHandleMove,
  onHandleUp,
  onUnpin,
  dataModel,
  dimmed,
  onHover,
  onToggleOpened,
  linkTo,
}: {
  box: Box;
  x: number;
  y: number;
  active: boolean;
  movable: boolean;
  pinned: boolean;
  dragging: boolean;
  onHandleDown: (event: PointerEvent) => void;
  onHandleMove: (event: PointerEvent) => void;
  onHandleUp: () => void;
  onUnpin: () => void;
  dataModel: DataModel;
  dimmed: boolean;
  onHover: (on: boolean) => void;
  onToggleOpened: () => void;
} & Pick<LinkProps, "linkTo">) {
  const { node } = box.graphNode;
  const segment = termToSegment(node.term, dataModel);
  const page = linkTo(segment, node);
  const kind = node.alsoShape ? "class-shape" : (node.kind ?? "class");

  const className = [
    "st-graph__node",
    `st-graph__node--${kind}`,
    node.origin !== "managed" && "st-graph__node--imported",
    node.context && "st-graph__node--context",
    active && "is-active",
    dimmed && "is-dimmed",
    dragging && "is-dragging",
  ]
    .filter(Boolean)
    .join(" ");

  const content = (
    <>
      <title>{box.tooltip}</title>
      <rect className="st-graph__box" width={box.width} height={box.height} rx="6" />
      {box.rows.length + box.more > 0 && (
        <path className="st-graph__divider" d={`M0 ${HEADER}H${box.width}`} />
      )}
      <g transform={`translate(${PAD_X} ${HEADER / 2})`}>
        {kind === "shape" ? (
          <rect
            className="st-graph__icon st-graph__icon--shape"
            x="0"
            y="-4"
            width="8"
            height="8"
            rx="1"
          />
        ) : (
          <circle className="st-graph__icon st-graph__icon--class" cx="4" cy="0" r="4" />
        )}
        {kind === "class-shape" && (
          <rect
            className="st-graph__icon st-graph__icon--shape"
            x="6"
            y="-4"
            width="8"
            height="8"
            rx="1"
          />
        )}
        <text className="st-graph__title" x={kind === "class-shape" ? ICON + 6 : ICON}>
          {box.title}
        </text>
      </g>
      {box.mark && (
        <text
          className={`st-graph__mark${box.mark.own ? " st-graph__mark--own" : ""}`}
          x={box.width - PAD_X}
          y={HEADER / 2}
        >
          {box.mark.label}
        </text>
      )}
      {box.rows.map((row, index) => (
        <text
          key={index}
          className="st-graph__row"
          x={PAD_X}
          y={HEADER + ROWS_PAD + ROW * index + ROW / 2}
        >
          <title>{row.title}</title>
          <tspan className="st-graph__property">{row.property}</tspan>
          {row.value && <tspan className="st-graph__value">{row.value}</tspan>}
        </text>
      ))}
    </>
  );
  // On hover or focus, above the box: its handle, its page and, once moved, back to the layout.
  // Opening the page is a button of its own, not a click on the box: dragging the box pans the
  // graph, and its handle moves it.
  const buttons = (movable ? 1 : 0) + (node.inert ? 0 : 1) + (movable && pinned ? 1 : 0);
  const toolbar = buttons > 0 && (
    <>
      {/* Keeps the box hovered on the way up to its toolbar. */}
      <rect className="st-graph__toolbar-bridge" y={-TOOLBAR} width={box.width} height={TOOLBAR} />
      <foreignObject
        className="st-graph__toolbar"
        x={box.width - buttons * TOOL}
        y={-TOOLBAR}
        width={buttons * TOOL}
        height={TOOLBAR}
      >
        <div className="st-graph__tools">
          {movable && (
            <Localized id="graph-move" attrs={{ title: true, "aria-label": true }}>
              <button
                type="button"
                className="st-manager__icon-button st-graph__handle"
                onPointerDown={onHandleDown}
                onPointerMove={onHandleMove}
                onPointerUp={onHandleUp}
                onPointerCancel={onHandleUp}
              >
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path d="M12 3v18M3 12h18M9 6l3 -3l3 3M9 18l3 3l3 -3M6 9l-3 3l3 3M18 9l3 3l-3 3" />
                </svg>
              </button>
            </Localized>
          )}
          {!node.inert && (
            <Localized id="graph-open" attrs={{ title: true, "aria-label": true }}>
              <Link to={page} className="st-manager__icon-button">
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path d="M12 6h-6a2 2 0 0 0 -2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-6M11 13l9 -9M15 4h5v5" />
                </svg>
              </Link>
            </Localized>
          )}
          {movable && pinned && (
            <Localized id="graph-unpin" attrs={{ title: true, "aria-label": true }}>
              <button type="button" className="st-manager__icon-button" onClick={onUnpin}>
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path d="M3 3l18 18M15 4.5l-3.249 3.249m-2.57 1.433l-2.181 .818l-1.5 1.5l7 7l1.5 -1.5l.82 -2.186m1.43 -2.563l3.25 -3.251M9 15l-4.5 4.5M14.5 4l5.5 5.5" />
                </svg>
              </button>
            </Localized>
          )}
        </div>
      </foreignObject>
    </>
  );

  // Outside the box's content: it opens the list.
  const more = box.more > 0 && (
    <g
      className="st-graph__more"
      role="button"
      tabIndex={0}
      aria-expanded={box.opened}
      transform={`translate(0 ${HEADER + ROWS_PAD + ROW * box.rows.length})`}
      onClick={onToggleOpened}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onToggleOpened();
      }}
    >
      <rect className="st-graph__more-hit" width={box.width} height={ROW} />
      <Localized
        id={box.opened ? "graph-fewer-properties" : "graph-more-properties"}
        vars={{ count: box.more }}
      >
        <text className="st-graph__row st-graph__more-text" x={PAD_X} y={ROW / 2} />
      </Localized>
    </g>
  );

  return (
    <g
      transform={`translate(${x} ${y})`}
      className={className}
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
    >
      {content}
      {more}
      {toolbar}
    </g>
  );
}

function LineLabel({ label, at }: { label: EdgeLabel; at: Point }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <rect className="st-graph__label-box" width={label.width} height={label.height} rx="3" />
      <text className="st-graph__label">
        {label.lines.map((line, index) => (
          <tspan key={index} x={label.width / 2} y={LABEL_PAD + LABEL_LINE * (index + 0.5)}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}
